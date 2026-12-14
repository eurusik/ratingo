import { Inject, Injectable, Logger } from '@nestjs/common';

import { type SQL, type SQLWrapper, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { type MediaType } from '@/common/enums/media-type.enum';
import { withDbError } from '@/common/utils/db-error.utils';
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

const FUZZY_TIER = sql.raw(String(SEARCH_MATCH_TIER.FUZZY));

const { mediaItems, mediaCatalogEvaluations } = schema;

const joinedAlternativeTitles = sql`COALESCE(immutable_array_to_string(${mediaItems.alternativeTitles}, ' '), '')`;

function containsTerm(text: SQLWrapper, { substring }: SearchPatterns): SQL {
  return sql`${text} ILIKE ${substring}`;
}

function resemblesTerm(text: SQLWrapper, { term }: SearchPatterns): SQL {
  return sql`${text} % ${term}`;
}

function nameMatches(name: SQLWrapper, patterns: SearchPatterns): SQL {
  return sql`(${containsTerm(name, patterns)} OR ${resemblesTerm(name, patterns)})`;
}

function alternativeTitlesMayMatch(patterns: SearchPatterns): SQL {
  return sql`(${containsTerm(joinedAlternativeTitles, patterns)} OR ${patterns.term} <% ${joinedAlternativeTitles})`;
}

function candidateFilter(patterns: SearchPatterns): SQL {
  return sql`(
    ${nameMatches(mediaItems.title, patterns)}
    OR ${nameMatches(mediaItems.originalTitle, patterns)}
    OR ${alternativeTitlesMayMatch(patterns)}
  )`;
}

function matchTier(name: SQLWrapper, patterns: SearchPatterns): SQL {
  const { term, prefix, wordPrefix } = patterns;
  const tiers: Array<[number, SQL]> = [
    [SEARCH_MATCH_TIER.EXACT, sql`lower(${name}) = lower(${term})`],
    [SEARCH_MATCH_TIER.PREFIX, sql`${name} ILIKE ${prefix}`],
    [SEARCH_MATCH_TIER.WORD_PREFIX, sql`${name} ILIKE ${wordPrefix}`],
    [SEARCH_MATCH_TIER.SUBSTRING, containsTerm(name, patterns)],
  ];
  const whens = tiers.map(
    ([tier, condition]) => sql`WHEN ${condition} THEN ${sql.raw(String(tier))}`,
  );
  return sql`CASE ${sql.join(whens, sql` `)} ELSE ${FUZZY_TIER} END`;
}

function nameMatchLateral(patterns: SearchPatterns): SQL {
  const name = sql.raw('name');
  return sql`
    SELECT
      MIN(${matchTier(name, patterns)}) AS tier,
      MAX(similarity(${name}, ${patterns.term})) AS best_similarity,
      bool_or(${nameMatches(name, patterns)}) AS matches
    FROM unnest(ARRAY[${mediaItems.title}, ${mediaItems.originalTitle}] || COALESCE(${mediaItems.alternativeTitles}, '{}')) AS ${name}
    WHERE ${name} IS NOT NULL
  `;
}

function eligibleEvaluationExists(): SQL {
  return sql`EXISTS (
    SELECT 1 FROM ${mediaCatalogEvaluations} e
    WHERE e.media_item_id = ${mediaItems.id}
      AND e.status = ${EligibilityStatus.ELIGIBLE}
      AND e.context = ${EvaluationContext.CATALOG}
  )`;
}

function rankingOrder(): SQL {
  return sql`
    name_match.tier,
    CASE WHEN name_match.tier = ${FUZZY_TIER} THEN name_match.best_similarity ELSE 0 END DESC,
    ${mediaItems.popularity} DESC NULLS LAST,
    ${mediaItems.id}
  `;
}

function searchSql(patterns: SearchPatterns, limit: number): SQL {
  return sql`
    SELECT
      ${mediaItems.id} AS id,
      ${mediaItems.tmdbId} AS tmdb_id,
      ${mediaItems.type} AS type,
      ${mediaItems.title} AS title,
      ${mediaItems.originalTitle} AS original_title,
      ${mediaItems.alternativeTitles} AS alternative_titles,
      ${mediaItems.slug} AS slug,
      ${mediaItems.posterPath} AS poster_path,
      ${mediaItems.rating} AS rating,
      ${mediaItems.releaseDate} AT TIME ZONE 'UTC' AS release_date,
      ${mediaItems.ingestionStatus} AS ingestion_status
    FROM ${mediaItems}
    CROSS JOIN LATERAL (${nameMatchLateral(patterns)}) AS name_match
    WHERE ${mediaItems.deletedAt} IS NULL
      AND ${mediaItems.ingestionStatus} = ${IngestionStatus.READY}
      AND ${candidateFilter(patterns)}
      AND name_match.matches
      AND ${eligibleEvaluationExists()}
    ORDER BY ${rankingOrder()}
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

  async execute(query: string, limit: number): Promise<LocalSearchResult[]> {
    const patterns = buildSearchPatterns(query);
    return withDbError(
      'search media',
      this.logger,
      () =>
        this.db.transaction(async (tx) => {
          await tx.execute(
            sql`SELECT set_config('pg_trgm.word_similarity_threshold', ${String(ALT_TITLES_WORD_SIMILARITY_THRESHOLD)}, true)`,
          );
          const rows = await tx.execute<MediaSearchRow>(searchSql(patterns, limit));
          return Array.from(rows).map(toLocalSearchResult);
        }),
      { queryLength: patterns.term.length, limit },
    );
  }
}
