import { eq, and, isNull, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import * as schema from '@/database/schema';

export const personCreditViewFields = {
  mediaType: schema.personCredits.mediaType,
  titleTmdbId: schema.personCredits.titleTmdbId,
  creditGroups: schema.personCredits.creditGroups,
  jobs: schema.personCredits.jobs,
  character: schema.personCredits.character,
  title: schema.personCredits.title,
  originalTitle: schema.personCredits.originalTitle,
  posterPath: schema.personCredits.posterPath,
  releaseDate: schema.personCredits.releaseDate,
  episodeCount: schema.personCredits.episodeCount,
  billingOrder: schema.personCredits.billingOrder,
  genreIds: schema.personCredits.genreIds,
  voteCount: schema.personCredits.voteCount,
  voteAverage: schema.personCredits.voteAverage,
  popularity: schema.personCredits.popularity,
  knownForRank: schema.personCredits.knownForRank,
  isBaseline: schema.personCredits.isBaseline,
  mediaItemId: schema.mediaItems.id,
  mediaSlug: schema.mediaItems.slug,
  titleStatus: sql<string | null>`coalesce(${schema.movies.status}, ${schema.shows.status})`,
  ratingoScore: schema.mediaStats.ratingoScore,
  qualityScore: schema.mediaStats.qualityScore,
  popularityScore: schema.mediaStats.popularityScore,
  watchersCount: schema.mediaStats.watchersCount,
  totalWatchers: schema.mediaStats.totalWatchers,
};

export type PersonCreditViewRow = Awaited<ReturnType<typeof selectPersonCreditViews>>[number];

export function selectPersonCreditViews(db: PostgresJsDatabase<typeof schema>) {
  return db
    .select(personCreditViewFields)
    .from(schema.personCredits)
    .leftJoin(
      schema.mediaItems,
      and(
        eq(schema.mediaItems.type, schema.personCredits.mediaType),
        eq(schema.mediaItems.tmdbId, schema.personCredits.titleTmdbId),
        isNull(schema.mediaItems.deletedAt),
        eq(schema.mediaItems.ingestionStatus, IngestionStatus.READY),
      ),
    )
    .leftJoin(schema.mediaStats, eq(schema.mediaStats.mediaItemId, schema.mediaItems.id))
    .leftJoin(schema.movies, eq(schema.movies.mediaItemId, schema.mediaItems.id))
    .leftJoin(schema.shows, eq(schema.shows.mediaItemId, schema.mediaItems.id));
}
