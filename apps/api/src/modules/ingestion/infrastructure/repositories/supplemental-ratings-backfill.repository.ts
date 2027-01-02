import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, eq, gt, gte, isNotNull, isNull, lt, lte, ne, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { MediaType } from '@/common/enums/media-type.enum';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import {
  effectiveTitleReleaseDate,
  excludeUnreleasedMovies,
} from '@/database/movie-release-conditions';
import * as schema from '@/database/schema';
import { allOf, anyOf } from '@/database/sql-conditions';
import { type BackfillPage } from '@/modules/ingestion/domain/repositories/backfill-page.interface';
import {
  type ISupplementalRatingsBackfillRepository,
  type SupplementalRatingsCandidate,
  type SupplementalRatingsFetchResult,
  type SupplementalRatingsFetchWindow,
} from '@/modules/ingestion/domain/repositories/supplemental-ratings-backfill.repository.interface';

@Injectable()
export class SupplementalRatingsBackfillRepository implements ISupplementalRatingsBackfillRepository {
  private readonly logger = new Logger(SupplementalRatingsBackfillRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  findCandidates({
    cursor,
    limit,
    ...window
  }: BackfillPage & SupplementalRatingsFetchWindow): Promise<SupplementalRatingsCandidate[]> {
    const conditions = [this.fetchDue(window)];

    if (cursor) {
      conditions.push(gt(schema.mediaItems.id, cursor));
    }

    return withDbError('find MDBList backfill candidates', this.logger, () =>
      this.db
        .select({
          id: schema.mediaItems.id,
          tmdbId: schema.mediaItems.tmdbId,
          type: schema.mediaItems.type,
        })
        .from(schema.mediaItems)
        .where(and(...conditions))
        .orderBy(schema.mediaItems.id)
        .limit(limit),
    );
  }

  async isFetchDue(mediaItemId: string, window: SupplementalRatingsFetchWindow): Promise<boolean> {
    const rows = await withDbError(
      'check MDBList fetch is due',
      this.logger,
      () =>
        this.db
          .select({ id: schema.mediaItems.id })
          .from(schema.mediaItems)
          .where(and(eq(schema.mediaItems.id, mediaItemId), this.fetchDue(window)))
          .limit(1),
      { mediaItemId },
    );

    return rows.length > 0;
  }

  private fetchDue(window: SupplementalRatingsFetchWindow): SQL {
    return allOf(
      isNotNull(schema.mediaItems.tmdbId),
      isNull(schema.mediaItems.deletedAt),
      this.missingOrSettlingRatings(window),
      this.lastFetchExpired(window),
      excludeUnreleasedMovies(window.releasedBy),
      this.excludeUnreleasedShows(window.releasedBy),
    );
  }

  private missingOrSettlingRatings(window: SupplementalRatingsFetchWindow): SQL {
    return anyOf(
      isNull(schema.mediaItems.ratingImdb),
      isNull(schema.mediaItems.ratingRottenTomatoes),
      isNull(schema.mediaItems.ratingRottenTomatoesAudience),
      gte(effectiveTitleReleaseDate(), window.settlingReleaseFrom.toISOString()),
    );
  }

  private lastFetchExpired(window: SupplementalRatingsFetchWindow): SQL {
    const { rtFetchedAt } = schema.mediaItems;
    const releaseDate = effectiveTitleReleaseDate();

    return anyOf(
      isNull(rtFetchedAt),
      lt(rtFetchedAt, window.fetchedBefore),
      allOf(
        gte(releaseDate, window.recentReleaseFrom.toISOString()),
        lte(releaseDate, window.releasedBy.toISOString()),
        anyOf(lt(rtFetchedAt, releaseDate), lt(rtFetchedAt, window.recentReleaseFetchedBefore)),
      ),
    );
  }

  private excludeUnreleasedShows(releasedBy: Date): SQL {
    const { type, releaseDate } = schema.mediaItems;

    return anyOf(ne(type, MediaType.SHOW), isNull(releaseDate), lte(releaseDate, releasedBy));
  }

  async saveFetchResult(
    mediaItemId: string,
    result: SupplementalRatingsFetchResult,
  ): Promise<void> {
    const { fetchedAt, ratings, ratingsChangedAt } = result;
    const update: Partial<typeof schema.mediaItems.$inferInsert> = { rtFetchedAt: fetchedAt };

    if (ratings.imdbRating != null) {
      update.ratingImdb = ratings.imdbRating;
    }
    if (ratings.imdbVotes != null) {
      update.voteCountImdb = ratings.imdbVotes;
    }
    if (ratings.rottenTomatoesCritics != null) {
      update.ratingRottenTomatoes = ratings.rottenTomatoesCritics;
    }
    if (ratings.rottenTomatoesAudience != null) {
      update.ratingRottenTomatoesAudience = ratings.rottenTomatoesAudience;
    }
    if (ratingsChangedAt) {
      update.updatedAt = ratingsChangedAt;
    }

    await withDbError(
      'persist MDBList ratings',
      this.logger,
      () =>
        this.db.update(schema.mediaItems).set(update).where(eq(schema.mediaItems.id, mediaItemId)),
      { mediaItemId },
    );
  }
}
