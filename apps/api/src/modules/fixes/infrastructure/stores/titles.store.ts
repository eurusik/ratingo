import { and, eq, exists, inArray, isNull, sql } from 'drizzle-orm';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { NotFoundException } from '@/common/exceptions';
import * as schema from '@/database/schema';
import { FixEntityKind } from '@/modules/fixes/domain/constants/fix.constants';
import type { FixPlace } from '@/modules/fixes/domain/entities/fix-place.entity';
import type {
  StoredTitle,
  TitleIdentity,
} from '@/modules/fixes/domain/entities/title-identity.entity';
import type { ChangedTitle } from '@/modules/fixes/domain/repositories/fix.repository.interface';

import { isWaitingForReview } from './open-fixes.store';
import { isPlacedOrDetached } from './overrides.store';
import type { FixesTransaction } from './transaction';

export interface EditedTitle {
  mediaItemId: string;
  hasOverrides: boolean;
  hasOpenFixes: boolean;
}

export async function findEditedTitle(
  tx: FixesTransaction,
  { type, tmdbId }: TitleIdentity,
): Promise<EditedTitle | null> {
  const overrides = tx
    .select({ id: schema.catalogOverrides.id })
    .from(schema.catalogOverrides)
    .where(and(eq(schema.catalogOverrides.mediaItemId, schema.mediaItems.id), isPlacedOrDetached));
  const openFixes = tx
    .select({ id: schema.catalogFixes.id })
    .from(schema.catalogFixes)
    .where(
      and(
        eq(schema.catalogFixes.mediaItemId, schema.mediaItems.id),
        isWaitingForReview,
        eq(schema.catalogFixes.entityKind, FixEntityKind.EPISODE),
      ),
    );
  const titles = await tx
    .select({
      mediaItemId: schema.mediaItems.id,
      hasOverrides: sql<boolean>`${exists(overrides)}`,
      hasOpenFixes: sql<boolean>`${exists(openFixes)}`,
    })
    .from(schema.mediaItems)
    .where(and(eq(schema.mediaItems.type, type), eq(schema.mediaItems.tmdbId, tmdbId)));
  return titles.find(({ hasOverrides, hasOpenFixes }) => hasOverrides || hasOpenFixes) ?? null;
}

export function findTitlesOfEpisodes(
  tx: FixesTransaction,
  episodeIds: readonly string[],
): Promise<StoredTitle[]> {
  return tx
    .selectDistinct({
      mediaItemId: schema.mediaItems.id,
      type: schema.mediaItems.type,
      tmdbId: schema.mediaItems.tmdbId,
    })
    .from(schema.episodes)
    .innerJoin(schema.shows, eq(schema.shows.id, schema.episodes.showId))
    .innerJoin(schema.mediaItems, eq(schema.mediaItems.id, schema.shows.mediaItemId))
    .where(inArray(schema.episodes.id, [...episodeIds]))
    .orderBy(schema.mediaItems.tmdbId);
}

export async function findTitle(tx: FixesTransaction, place: FixPlace): Promise<ChangedTitle> {
  const titles = await tx
    .select({
      type: schema.mediaItems.type,
      tmdbId: schema.mediaItems.tmdbId,
      slug: schema.mediaItems.slug,
    })
    .from(schema.mediaItems)
    .where(and(eq(schema.mediaItems.id, place.mediaItemId), isNull(schema.mediaItems.deletedAt)));
  const title = titles.at(0);
  if (!title) throw toPlaceNotFound(place);
  return title;
}

export async function findUsCertification(
  tx: FixesTransaction,
  mediaItemId: string,
): Promise<string | null> {
  const [title] = await tx
    .select({ usCertification: schema.mediaItems.usCertification })
    .from(schema.mediaItems)
    .where(eq(schema.mediaItems.id, mediaItemId));
  return title.usCertification;
}

export function toPlaceNotFound({ mediaItemId, address }: FixPlace): NotFoundException {
  return address === null
    ? new NotFoundException(ErrorCode.MEDIA_NOT_FOUND, 'Media not found', { mediaItemId })
    : new NotFoundException(ErrorCode.RESOURCE_NOT_FOUND, 'Episode not found', {
        mediaItemId,
        ...address,
      });
}
