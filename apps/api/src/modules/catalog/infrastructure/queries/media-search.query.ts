import { Inject, Injectable, Logger } from '@nestjs/common';

import { type SQL, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { type MediaType } from '@/common/enums/media-type.enum';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { type LocalSearchResult } from '@/modules/catalog/domain/models/search-result.model';
import { EligibilityStatus, EvaluationContext } from '@/modules/catalog-policy/public';
import {
  applyTitleSearchSettings,
  catalogTitleCandidates,
  mediaItemNames,
  hasConfidentMatch,
  type RankedTitle,
  type TitleMatchColumns,
  titleMatchLateral,
  titleMatchRelevance,
  TitleSearchMode,
  type TitleSearchQuery,
  toTitleMatch,
} from '@/modules/shared/title-search';

type MediaSearchRow = TitleMatchColumns & {
  id: string;
  tmdb_id: number;
  type: MediaType;
  title: string;
  original_title: string | null;
  english_title: string | null;
  alternative_titles: string[] | null;
  slug: string;
  poster_path: string | null;
  rating: number | null;
  release_date: string | null;
  ingestion_status: string;
  vote_count: number | null;
  popularity: number | null;
};

function toLocalSearchResult(row: MediaSearchRow): LocalSearchResult {
  return {
    id: row.id,
    tmdbId: row.tmdb_id,
    type: row.type,
    title: row.title,
    originalTitle: row.original_title,
    englishTitle: row.english_title,
    alternativeTitles: row.alternative_titles,
    slug: row.slug,
    posterPath: row.poster_path,
    rating: row.rating,
    releaseDate: row.release_date ? new Date(row.release_date) : null,
    ingestionStatus: row.ingestion_status,
    voteCount: row.vote_count ?? 0,
    popularity: row.popularity ?? 0,
    match: toTitleMatch(row),
  };
}

function asCatalogTitle(result: LocalSearchResult): RankedTitle {
  return { ...result, isInCatalog: true };
}

const { mediaItems, mediaCatalogEvaluations, catalogPolicies } = schema;

const MATCH_ALIAS = 'name_match';

function eligibleEvaluationExists(): SQL {
  return sql`EXISTS (
    SELECT 1 FROM ${mediaCatalogEvaluations} e
    JOIN ${catalogPolicies} p ON p.version = e.policy_version AND p.is_active = true
    WHERE e.media_item_id = ${mediaItems.id}
      AND e.status = ${EligibilityStatus.ELIGIBLE}
      AND e.context = ${EvaluationContext.CATALOG}
  )`;
}

const releaseYear = sql`extract(year from ${mediaItems.releaseDate})::int`;

function searchSql(query: TitleSearchQuery, mode: TitleSearchMode, limit: number): SQL {
  const match = sql.raw(MATCH_ALIAS);
  return sql`
    SELECT
      ${mediaItems.id} AS id,
      ${mediaItems.tmdbId} AS tmdb_id,
      ${mediaItems.type} AS type,
      ${mediaItems.title} AS title,
      ${mediaItems.originalTitle} AS original_title,
      ${mediaItems.englishTitle} AS english_title,
      ${mediaItems.alternativeTitles} AS alternative_titles,
      ${mediaItems.slug} AS slug,
      ${mediaItems.posterPath} AS poster_path,
      ${mediaItems.rating} AS rating,
      ${mediaItems.releaseDate} AT TIME ZONE 'UTC' AS release_date,
      ${mediaItems.ingestionStatus} AS ingestion_status,
      ${mediaItems.voteCount} AS vote_count,
      ${mediaItems.popularity} AS popularity,
      ${match}.*
    FROM ${mediaItems}
    CROSS JOIN LATERAL ${titleMatchLateral(mediaItemNames, releaseYear, query, mode)} AS ${match}
    WHERE ${mediaItems.deletedAt} IS NULL
      AND ${mediaItems.ingestionStatus} = ${IngestionStatus.READY}
      AND ${catalogTitleCandidates(query, mode)}
      AND ${eligibleEvaluationExists()}
    ORDER BY
      ${titleMatchRelevance(MATCH_ALIAS, mediaItems.voteCount, mediaItems.popularity)} DESC,
      ${mediaItems.voteCount} DESC NULLS LAST,
      ${mediaItems.popularity} DESC NULLS LAST,
      ${mediaItems.id}
    LIMIT ${limit}
  `;
}

@Injectable()
export class MediaSearchQuery {
  private readonly logger = new Logger(MediaSearchQuery.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async execute(query: TitleSearchQuery, limit: number): Promise<LocalSearchResult[]> {
    return withDbError(
      'search media',
      this.logger,
      () =>
        this.db.transaction(async (tx) => {
          const strong = await tx.execute<MediaSearchRow>(
            searchSql(query, TitleSearchMode.STRONG, limit),
          );
          const strongResults = Array.from(strong).map(toLocalSearchResult);
          if (query.isShort || hasConfidentMatch(strongResults.map(asCatalogTitle))) {
            return strongResults;
          }
          await applyTitleSearchSettings(tx);
          const fuzzy = await tx.execute<MediaSearchRow>(
            searchSql(query, TitleSearchMode.FUZZY, limit),
          );
          const strongIds = new Set(strongResults.map((result) => result.id));
          const fuzzyResults = Array.from(fuzzy)
            .map(toLocalSearchResult)
            .filter((result) => !strongIds.has(result.id));
          return [...strongResults, ...fuzzyResults];
        }),
      { queryLength: query.text.length, limit },
    );
  }
}
