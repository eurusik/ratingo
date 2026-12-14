import { Inject, Injectable, Logger } from '@nestjs/common';

import { type SQL, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { type MediaType } from '@/common/enums/media-type.enum';
import { errorMessage } from '@/common/utils/error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { type LocalSearchResult } from '@/modules/catalog/domain/models/search-result.model';
import { EligibilityStatus, EvaluationContext } from '@/modules/catalog-policy/public';

import { escapeLikePattern } from '../utils/like-escape.utils';

const ALT_TITLES_WORD_SIMILARITY_THRESHOLD = 0.3;

const SEARCH_MATCH_TIER = {
  EXACT: 0,
  PREFIX: 1,
  WORD_PREFIX: 2,
  SUBSTRING: 3,
  FUZZY: 4,
} as const;

type SearchMatchTier = (typeof SEARCH_MATCH_TIER)[keyof typeof SEARCH_MATCH_TIER];

type MediaSearchRow = {
  id: string;
  tmdb_id: number;
  type: MediaType;
  title: string;
  original_title: string | null;
  alternative_titles: string[] | null;
  slug: string;
  poster_path: string | null;
  rating: number | null;
  release_date: string | null;
  ingestion_status: string;
};

interface SearchPatterns {
  term: string;
  prefix: string;
  wordPrefix: string;
  substring: string;
}

function buildSearchPatterns(query: string): SearchPatterns {
  const term = query.trim();
  const escaped = escapeLikePattern(term);
  return {
    term,
    prefix: `${escaped}%`,
    wordPrefix: `% ${escaped}%`,
    substring: `%${escaped}%`,
  };
}

function tierLiteral(tier: SearchMatchTier): SQL {
  return sql.raw(String(tier));
}

function toLocalSearchResult(row: MediaSearchRow): LocalSearchResult {
  return {
    id: row.id,
    tmdbId: row.tmdb_id,
    type: row.type,
    title: row.title,
    originalTitle: row.original_title,
    alternativeTitles: row.alternative_titles,
    slug: row.slug,
    posterPath: row.poster_path,
    rating: row.rating,
    releaseDate: row.release_date ? new Date(row.release_date) : null,
    ingestionStatus: row.ingestion_status,
  };
}

@Injectable()
export class MediaSearchQuery {
  private readonly logger = new Logger(MediaSearchQuery.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async execute(query: string, limit: number): Promise<LocalSearchResult[]> {
    try {
      const patterns = buildSearchPatterns(query);
      return await this.db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT set_config('pg_trgm.word_similarity_threshold', ${String(ALT_TITLES_WORD_SIMILARITY_THRESHOLD)}, true)`,
        );
        const rows = await tx.execute<MediaSearchRow>(this.buildSearchSql(patterns, limit));
        return Array.from(rows).map(toLocalSearchResult);
      });
    } catch (error: unknown) {
      this.logger.error(`Failed to search media for "${query}": ${errorMessage(error)}`);
      return [];
    }
  }

  private buildSearchSql(patterns: SearchPatterns, limit: number): SQL {
    const { term, prefix, wordPrefix, substring } = patterns;
    const m = schema.mediaItems;
    const joinedAltTitles = sql`COALESCE(immutable_array_to_string(${m.alternativeTitles}, ' '), '')`;

    return sql`
      SELECT
        ${m.id} AS id,
        ${m.tmdbId} AS tmdb_id,
        ${m.type} AS type,
        ${m.title} AS title,
        ${m.originalTitle} AS original_title,
        ${m.alternativeTitles} AS alternative_titles,
        ${m.slug} AS slug,
        ${m.posterPath} AS poster_path,
        ${m.rating} AS rating,
        ${m.releaseDate} AT TIME ZONE 'UTC' AS release_date,
        ${m.ingestionStatus} AS ingestion_status
      FROM ${m}
      CROSS JOIN LATERAL (
        SELECT
          MIN(CASE
            WHEN lower(name) = lower(${term}) THEN ${tierLiteral(SEARCH_MATCH_TIER.EXACT)}
            WHEN name ILIKE ${prefix} THEN ${tierLiteral(SEARCH_MATCH_TIER.PREFIX)}
            WHEN name ILIKE ${wordPrefix} THEN ${tierLiteral(SEARCH_MATCH_TIER.WORD_PREFIX)}
            WHEN name ILIKE ${substring} THEN ${tierLiteral(SEARCH_MATCH_TIER.SUBSTRING)}
            ELSE ${tierLiteral(SEARCH_MATCH_TIER.FUZZY)}
          END) AS tier,
          MAX(similarity(name, ${term})) AS best_similarity,
          bool_or(name % ${term}) AS is_fuzzy_match
        FROM unnest(ARRAY[${m.title}, ${m.originalTitle}] || COALESCE(${m.alternativeTitles}, '{}')) AS name
        WHERE name IS NOT NULL
      ) AS name_match
      WHERE ${m.deletedAt} IS NULL
        AND ${m.ingestionStatus} = ${IngestionStatus.READY}
        AND (
          ${m.title} ILIKE ${substring}
          OR ${m.originalTitle} ILIKE ${substring}
          OR ${m.title} % ${term}
          OR ${m.originalTitle} % ${term}
          OR ${joinedAltTitles} ILIKE ${substring}
          OR ${term} <% ${joinedAltTitles}
        )
        AND (name_match.tier < ${tierLiteral(SEARCH_MATCH_TIER.FUZZY)} OR name_match.is_fuzzy_match)
        AND EXISTS (
          SELECT 1 FROM ${schema.mediaCatalogEvaluations} e
          WHERE e.media_item_id = ${m.id}
            AND e.status = ${EligibilityStatus.ELIGIBLE}
            AND e.context = ${EvaluationContext.CATALOG}
        )
      ORDER BY
        name_match.tier,
        CASE WHEN name_match.tier = ${tierLiteral(SEARCH_MATCH_TIER.FUZZY)} THEN name_match.best_similarity ELSE 0 END DESC,
        ${m.popularity} DESC NULLS LAST,
        ${m.id}
      LIMIT ${limit}
    `;
  }
}
