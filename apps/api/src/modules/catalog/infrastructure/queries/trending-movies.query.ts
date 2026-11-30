import { Inject, Injectable, Logger } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';

import { eq, and, sql, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { DatabaseException } from '@/common/exceptions/database.exception';
import { firstOrUndefined } from '@/common/utils/array.utils';
import { toError } from '@/common/utils/error.utils';
import traktConfig, { isTraktConfigured } from '@/config/trakt.config';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  type CatalogSort,
  type SortOrder,
  type VoteSource,
  CATALOG_SORT,
  SORT_ORDER,
  VOTE_SOURCE,
} from '@/modules/catalog/domain/constants/catalog-query.constants';
import { LIST_CONTEXT } from '@/modules/catalog/domain/constants/catalog.constants';
import type { TrendingMovieItem } from '@/modules/catalog/domain/repositories/movie.repository.interface';
import type {
  TrendingQueryResult,
  ListContext,
  ScoreFilterOptions,
} from '@/modules/catalog/domain/types/query.types';
import { EvaluationContext } from '@/modules/catalog-policy/public';

import {
  buildTrendingMovieConditions,
  checkContextEvaluationsExist,
  createDegradedResponse,
  createSuccessMeta,
  GenreQuery,
  MovieResultMapper,
  movieSelectFields,
  type MovieSelectRow,
  buildMovieSortOrder,
} from './shared';

/**
 * Options for trending movies query.
 */
export interface TrendingMoviesOptions extends ScoreFilterOptions {
  limit?: number;
  offset?: number;
  genres?: string[];
  sort?: CatalogSort;
  order?: SortOrder;
  voteSource?: VoteSource;
  minVotes?: number;
  year?: number;
  yearFrom?: number;
  yearTo?: number;
  /** List context for freshness filtering (default: catalog) */
  context?: ListContext;
}

/**
 * Fetches trending movies sorted by popularity and rating.
 *
 * Retrieves movies with stats, external ratings, and genres,
 * applying optional filters for rating and genre.
 *
 * @throws {DatabaseException} When database query fails
 */
@Injectable()
export class TrendingMoviesQuery {
  private readonly logger = new Logger(TrendingMoviesQuery.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
    private readonly genreQuery: GenreQuery,
    @Inject(traktConfig.KEY)
    private readonly trakt: ConfigType<typeof traktConfig>,
  ) {}

  /**
   * Executes the trending movies query.
   * Only returns ELIGIBLE items (filtered via media_catalog_evaluations).
   *
   * Returns degraded state if no evaluations exist for the trending context
   * with the active policy version.
   *
   * @param {TrendingMoviesOptions} options - Query options (limit, offset, filters)
   * @returns {Promise<TrendingQueryResult<TrendingMovieItem>>} List of trending movies with stats and genres
   * @throws {DatabaseException} When database query fails
   */
  async execute(options: TrendingMoviesOptions): Promise<TrendingQueryResult<TrendingMovieItem>> {
    const {
      limit = 20,
      offset = 0,
      minRatingo,
      minQuality,
      genres,
      sort = CATALOG_SORT.TRENDING,
      order = SORT_ORDER.DESC,
      voteSource = VOTE_SOURCE.TMDB,
      minVotes,
      year,
      yearFrom,
      yearTo,
      context = LIST_CONTEXT.CATALOG,
    } = options;

    try {
      // Check for degraded state before executing main query
      const evaluationsExist = await checkContextEvaluationsExist(
        this.db,
        EvaluationContext.TRENDING,
      );

      if (!evaluationsExist) {
        this.logger.warn(
          `Degraded state: no evaluations for context=${EvaluationContext.TRENDING} with active policy`,
        );
        return createDegradedResponse<TrendingMovieItem>(
          'Context evaluations missing - evaluation in progress',
        );
      }

      const conditions = buildTrendingMovieConditions(this.db, {
        context,
        requireLiveWatchers: isTraktConfigured(this.trakt),
        minRatingo,
        minQuality,
        genres,
        voteSource,
        minVotes,
        year,
        yearFrom,
        yearTo,
      });

      const results = await this.db
        .select(movieSelectFields)
        .from(schema.movies)
        .innerJoin(schema.mediaItems, eq(schema.movies.mediaItemId, schema.mediaItems.id))
        .innerJoin(schema.catalogPolicies, eq(schema.catalogPolicies.isActive, true))
        .innerJoin(
          schema.mediaCatalogEvaluations,
          and(
            eq(schema.mediaItems.id, schema.mediaCatalogEvaluations.mediaItemId),
            eq(schema.mediaCatalogEvaluations.policyVersion, schema.catalogPolicies.version),
            eq(schema.mediaCatalogEvaluations.context, EvaluationContext.TRENDING),
          ),
        )
        .leftJoin(schema.mediaStats, eq(schema.mediaItems.id, schema.mediaStats.mediaItemId))
        .where(and(...conditions))
        .orderBy(...buildMovieSortOrder(sort, order))
        .limit(limit)
        .offset(offset);

      const total = await this.countTotal(conditions);
      const mediaItemIds = results.map((m) => m.mediaItemId);
      const genresMap = await this.genreQuery.fetchForMediaItems(mediaItemIds);

      const mapped = MovieResultMapper.mapManyTrending(results as MovieSelectRow[], genresMap);
      const withTotal = mapped as TrendingQueryResult<TrendingMovieItem>;
      withTotal.total = total;
      withTotal.meta = createSuccessMeta();
      return withTotal;
    } catch (error) {
      const err = toError(error);
      this.logger.error(`Failed to find trending movies: ${err.message}`, err.stack);
      throw new DatabaseException('Failed to fetch trending movies', {
        originalError: err.message,
      });
    }
  }

  private async countTotal(conditions: SQL[]): Promise<number> {
    const totalRow = firstOrUndefined(
      await this.db
        .select({ total: sql<number>`count(*)` })
        .from(schema.movies)
        .innerJoin(schema.mediaItems, eq(schema.movies.mediaItemId, schema.mediaItems.id))
        .innerJoin(schema.catalogPolicies, eq(schema.catalogPolicies.isActive, true))
        .innerJoin(
          schema.mediaCatalogEvaluations,
          and(
            eq(schema.mediaItems.id, schema.mediaCatalogEvaluations.mediaItemId),
            eq(schema.mediaCatalogEvaluations.policyVersion, schema.catalogPolicies.version),
            eq(schema.mediaCatalogEvaluations.context, EvaluationContext.TRENDING),
          ),
        )
        .leftJoin(schema.mediaStats, eq(schema.mediaItems.id, schema.mediaStats.mediaItemId))
        .where(and(...conditions)),
    );
    return Number(totalRow?.total ?? 0);
  }
}
