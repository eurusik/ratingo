import { and, inArray } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import * as schema from '@/database/schema';
import { ImageOrigin } from '@/modules/fixes/domain/constants/image.constants';
import type { ChosenImage } from '@/modules/fixes/domain/entities/title-image.entity';

import type { FixesTransaction } from './transaction';

export interface PictureReference {
  mediaItemId: string;
  path: string;
}

export type PictureLanguages = ReadonlyMap<string, string | null>;

export async function rememberChosenImages(
  tx: FixesTransaction,
  images: readonly ChosenImage[],
  { mediaItemId, actorId, now }: { mediaItemId: string; actorId: string; now: Date },
): Promise<void> {
  if (images.length === 0) return;
  await tx
    .insert(schema.catalogImages)
    .values(
      images.map(({ kind, path, language, width, height }) => ({
        mediaItemId,
        kind,
        origin: ImageOrigin.TMDB,
        path,
        language,
        width,
        height,
        addedBy: actorId,
        readyAt: now,
        publishedAt: now,
        touchedAt: now,
      })),
    )
    .onConflictDoNothing();
}

export async function findPictureLanguages(
  db: PostgresJsDatabase<typeof schema>,
  pictures: readonly PictureReference[],
): Promise<PictureLanguages> {
  if (pictures.length === 0) return new Map();
  const { mediaItemId, path, language } = schema.catalogImages;
  const rows = await db
    .select({ mediaItemId, path, language })
    .from(schema.catalogImages)
    .where(
      and(
        inArray(mediaItemId, [...new Set(pictures.map((picture) => picture.mediaItemId))]),
        inArray(path, [...new Set(pictures.map((picture) => picture.path))]),
      ),
    );
  return new Map(rows.map((row) => [toPictureKey(row), row.language]));
}

export function toPictureKey({ mediaItemId, path }: PictureReference): string {
  return `${mediaItemId}:${path}`;
}
