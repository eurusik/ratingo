import { and, eq, isNotNull, sql } from 'drizzle-orm';

import * as schema from '@/database/schema';
import type { TrailerOverride } from '@/modules/fixes/domain/entities/stored-override.entity';
import type { SourceVideo } from '@/modules/fixes/domain/entities/trailer.entity';
import { followSource } from '@/modules/fixes/domain/policies/trailer-change.policy';
import {
  isSameVideoList,
  materializeTrailers,
  readTrailerEdits,
  type TrailerSources,
} from '@/modules/fixes/domain/policies/trailer-list.policy';

import { loadTrailerOverrides, saveOverrides } from './overrides.store';
import type { FixesTransaction } from './transaction';

export interface StoredTrailers {
  videos: SourceVideo[];
  source: SourceVideo[];
  originalLanguage: string | null;
  overrides: TrailerOverride[];
}

export async function readTrailers(
  tx: FixesTransaction,
  mediaItemId: string,
): Promise<StoredTrailers> {
  const { videos, sourceVideos, originalLanguage } = schema.mediaItems;
  const [row] = await tx
    .select({ videos, sourceVideos, originalLanguage })
    .from(schema.mediaItems)
    .where(eq(schema.mediaItems.id, mediaItemId));
  const overrides = await loadTrailerOverrides(tx, mediaItemId);
  const shown = row.videos ?? [];
  return {
    videos: shown,
    source: overrides.length > 0 ? (row.sourceVideos ?? shown) : shown,
    originalLanguage: row.originalLanguage,
    overrides,
  };
}

export function toTrailerSources({
  source,
  overrides,
  originalLanguage,
}: Omit<StoredTrailers, 'videos'>): TrailerSources {
  return { source, edits: readTrailerEdits(overrides), originalLanguage };
}

export async function showTrailers(
  tx: FixesTransaction,
  mediaItemId: string,
  trailers: Omit<StoredTrailers, 'videos'>,
): Promise<void> {
  await tx
    .update(schema.mediaItems)
    .set({
      sourceVideos: trailers.source,
      videos: materializeTrailers(toTrailerSources(trailers)),
      updatedAt: sql`now()`,
    })
    .where(eq(schema.mediaItems.id, mediaItemId));
}

export async function takeOffOurTrailers(tx: FixesTransaction, mediaItemId: string): Promise<void> {
  const { id, sourceVideos } = schema.mediaItems;
  await tx
    .update(schema.mediaItems)
    .set({ videos: sql`${sourceVideos}` })
    .where(and(eq(id, mediaItemId), isNotNull(sourceVideos)));
}

export async function putBackOurTrailers(
  tx: FixesTransaction,
  mediaItemId: string,
  now: Date,
): Promise<void> {
  const { videos: source, originalLanguage, overrides } = await readTrailers(tx, mediaItemId);
  const followed = overrides.map((override) => followSource(override, source));
  await saveOverrides(tx, followed, now);
  await showTrailers(tx, mediaItemId, { source, originalLanguage, overrides: followed });
}

export async function healTrailers(tx: FixesTransaction, mediaItemId: string): Promise<string[]> {
  const trailers = await readTrailers(tx, mediaItemId);
  const { edits, ...rest } = toTrailerSources(trailers);
  if (edits.size === 0) return [];
  if (isSameVideoList(trailers.videos, materializeTrailers({ ...rest, edits }))) return [];
  await showTrailers(tx, mediaItemId, trailers);
  return trailers.overrides.flatMap(({ id, value }) => (value === null ? [] : id));
}
