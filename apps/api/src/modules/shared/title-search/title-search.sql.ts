import { and, type SQL, type SQLWrapper, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import type * as schema from '@/database/schema';
import { mediaItems } from '@/database/schema';

import {
  isConfidentScore,
  parseTitleSearchQuery,
  prefersRetypedScore,
  retypedQuery,
  weakMatchFloor,
  TITLE_RANKING_WEIGHTS as W,
  type TitleMatch,
  TitleMatchTier,
  TitleNameKind,
  type TitleSearchQuery,
} from './domain';

const ALT_TITLES_WORD_SIMILARITY_THRESHOLD = 0.3;

export const TitleSearchMode = {
  STRONG: 'strong',
  FUZZY: 'fuzzy',
  ANY: 'any',
} as const;

export type TitleSearchMode = (typeof TitleSearchMode)[keyof typeof TitleSearchMode];

export type TitleMatchColumns = {
  match_tier: number;
  year_matches: boolean;
  matched_whole_query: boolean;
  article_stripped: boolean;
  name_kind: number;
  has_extra_words: boolean;
  similarity: number;
  matched_name: string | null;
};

type Database = PostgresJsDatabase<typeof schema>;
type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
type TitleSearchExecutor = Database | Transaction;

const PRIMARY_NAME_COUNT = 2;
const TIER = {
  exact: sql.raw(String(TitleMatchTier.EXACT)),
  prefix: sql.raw(String(TitleMatchTier.PREFIX)),
  wordPrefix: sql.raw(String(TitleMatchTier.WORD_PREFIX)),
  substring: sql.raw(String(TitleMatchTier.SUBSTRING)),
  fuzzy: sql.raw(String(TitleMatchTier.FUZZY)),
  none: sql.raw(String(TitleMatchTier.FUZZY + 1)),
};

export function toTitleMatch(columns: TitleMatchColumns): TitleMatch {
  return {
    tier: Number(columns.match_tier) as TitleMatch['tier'],
    yearMatches: columns.year_matches,
    matchedWholeQuery: columns.matched_whole_query,
    articleStripped: columns.article_stripped,
    nameKind: Number(columns.name_kind) as TitleMatch['nameKind'],
    hasExtraWords: columns.has_extra_words,
    similarity: Number(columns.similarity),
    matchedName: columns.matched_name,
  };
}

const norm = (value: SQLWrapper | string): SQL => sql`title_norm(${value})`;
const bare = (value: SQLWrapper | string): SQL => sql`title_bare(${value})`;

const joinedAlternativeTitles = sql`immutable_array_to_string(${mediaItems.alternativeTitles}, ' ')`;

function queryVariants(query: TitleSearchQuery): SQL {
  const rows = [sql`(true, ${norm(query.text)}, ${bare(query.text)})`];
  if (query.yearlessText !== null) {
    rows.push(sql`(false, ${norm(query.yearlessText)}, ${bare(query.yearlessText)})`);
  }
  return sql`(VALUES ${sql.join(rows, sql`, `)}) AS v(whole, norm, bare)`;
}

function strongNameCondition(query: TitleSearchQuery): SQL {
  if (query.isShort) {
    return sql`(n.norm LIKE v.norm || '%' OR n.norm LIKE '% ' || v.norm || '%' OR n.bare LIKE v.bare || '%')`;
  }
  return sql`(n.norm LIKE '%' || v.norm || '%' OR n.bare LIKE '%' || v.bare || '%')`;
}

function fuzzyNameCondition(query: TitleSearchQuery): SQL {
  return query.isShort ? sql`false` : sql`(v.whole AND n.bare % v.bare)`;
}

function nameCondition(query: TitleSearchQuery, mode: TitleSearchMode): SQL {
  if (mode === TitleSearchMode.STRONG) return strongNameCondition(query);
  if (mode === TitleSearchMode.FUZZY) return fuzzyNameCondition(query);
  return sql`(${strongNameCondition(query)} OR ${fuzzyNameCondition(query)})`;
}

function wordPrefixCondition(query: TitleSearchQuery, text: SQL, term: SQL): SQL {
  const wordStart = sql`${text} LIKE '% ' || ${term} || '%'`;
  return query.usesUnspacedScript
    ? sql`(${wordStart} OR ${text} LIKE '%' || ${term} || '%')`
    : wordStart;
}

function tierOf(query: TitleSearchQuery, text: SQL, term: SQL): SQL {
  const exact = sql`WHEN ${text} = ${term} THEN ${TIER.exact}`;
  const prefix = sql`WHEN ${text} LIKE ${term} || '%' THEN ${TIER.prefix}`;
  return sql`CASE ${exact} ${prefix}
    WHEN ${wordPrefixCondition(query, text, term)} THEN ${TIER.wordPrefix}
    WHEN ${text} LIKE '%' || ${term} || '%' THEN ${TIER.substring}
    ELSE ${TIER.none} END`;
}

function namedMatchSelect(
  names: SQLWrapper,
  releaseYear: SQLWrapper,
  query: TitleSearchQuery,
  mode: TitleSearchMode,
): SQL {
  const normTier = tierOf(query, sql`n.norm`, sql`v.norm`);
  const bareTier = tierOf(query, sql`n.bare`, sql`v.bare`);
  const strongTier = sql`LEAST(${normTier}, ${bareTier})`;
  const tier =
    mode === TitleSearchMode.FUZZY
      ? TIER.fuzzy
      : sql`CASE WHEN ${strongTier} <= ${TIER.substring} THEN ${strongTier} ELSE ${TIER.fuzzy} END`;
  const yearCheck =
    query.year === null
      ? sql`false`
      : sql`COALESCE(NOT v.whole AND ${releaseYear} = ${query.year}, false)`;

  return sql`
    SELECT
      ${tier} AS match_tier,
      ${yearCheck} AS year_matches,
      v.whole AS matched_whole_query,
      (${normTier} > ${bareTier}) AS article_stripped,
      n.kind AS name_kind,
      (cardinality(string_to_array(n.bare, ' ')) > cardinality(string_to_array(v.bare, ' '))) AS has_extra_words,
      similarity(n.bare, v.bare) AS similarity,
      n.name AS matched_name
    FROM (
      SELECT normalized.*, title_strip_article(normalized.norm) AS bare
      FROM (
        SELECT
          CASE WHEN u.ord <= ${PRIMARY_NAME_COUNT} THEN 0 ELSE 1 END AS kind,
          u.name,
          ${norm(sql`u.name`)} AS norm
        FROM unnest(${names}) WITH ORDINALITY AS u(name, ord)
        WHERE u.name IS NOT NULL
      ) AS normalized
    ) AS n
    CROSS JOIN ${queryVariants(query)}
    WHERE v.norm <> '' AND ${nameCondition(query, mode)}
  `;
}

const numericLiteral = (value: number): SQL => sql.raw(String(value));

function matchPenaltySql(column: (name: string) => SQL): SQL {
  const tierPenalty = Object.entries(W.TIER_PENALTY).map(
    ([tier, penalty]) => sql`WHEN ${numericLiteral(Number(tier))} THEN ${numericLiteral(penalty)}`,
  );
  return sql`(
    CASE ${column('match_tier')} ${sql.join(tierPenalty, sql` `)} ELSE 0 END
    + CASE WHEN ${column('article_stripped')} THEN ${numericLiteral(W.ARTICLE_STRIPPED_PENALTY)} ELSE 0 END
    + CASE
        WHEN ${column('name_kind')} <> ${numericLiteral(TitleNameKind.ALTERNATIVE)} THEN 0
        WHEN ${column('match_tier')} = ${TIER.exact} THEN ${numericLiteral(W.ALTERNATIVE_NAME_PENALTY)}
        ELSE ${numericLiteral(W.PARTIAL_ALTERNATIVE_NAME_PENALTY)}
      END
    + CASE WHEN ${column('has_extra_words')} THEN ${numericLiteral(W.EXTRA_WORDS_PENALTY)} ELSE 0 END
    + CASE
        WHEN ${column('year_matches')} THEN ${numericLiteral(-W.YEAR_MATCH_BONUS)}
        WHEN ${column('matched_whole_query')} THEN 0
        ELSE ${numericLiteral(W.OTHER_YEAR_PENALTY)}
      END
    - CASE WHEN ${column('match_tier')} = ${TIER.fuzzy} THEN ${column('similarity')} * ${numericLiteral(W.FUZZY_SIMILARITY_BONUS)} ELSE 0 END
  )`;
}

function notabilitySql(voteCount: SQLWrapper, popularity: SQLWrapper): SQL {
  return sql`${numericLiteral(W.NOTABILITY)} * log(GREATEST(COALESCE(${voteCount}, 0), 0) + GREATEST(COALESCE(${popularity}, 0), 0) * ${numericLiteral(W.POPULARITY_AS_VOTES)} + 1)`;
}

const bareColumn = (name: string): SQL => sql.raw(name);

const bestMatchOrder = sql`${matchPenaltySql(bareColumn)}, similarity DESC, matched_name`;

export function titleNames(
  title: SQLWrapper,
  originalTitle: SQLWrapper,
  alternativeTitles?: SQLWrapper,
): SQL {
  const primary = sql`ARRAY[${title}, ${originalTitle}]::text[]`;
  return alternativeTitles
    ? sql`(${primary} || COALESCE(${alternativeTitles}, '{}'::text[]))`
    : primary;
}

export const mediaItemNames = titleNames(
  mediaItems.title,
  mediaItems.originalTitle,
  mediaItems.alternativeTitles,
);

export function titleMatchLateral(
  names: SQLWrapper,
  releaseYear: SQLWrapper,
  query: TitleSearchQuery,
  mode: TitleSearchMode,
): SQL {
  return sql`(SELECT * FROM (${namedMatchSelect(names, releaseYear, query, mode)}) AS candidate ORDER BY ${bestMatchOrder} LIMIT 1)`;
}

export function titleMatchRelevance(
  alias: string,
  voteCount: SQLWrapper,
  popularity: SQLWrapper,
): SQL {
  const column = (name: string) => sql.raw(`${alias}.${name}`);
  return sql`(${notabilitySql(voteCount, popularity)} - ${matchPenaltySql(column)} + ${numericLiteral(W.IN_CATALOG_BONUS)})`;
}

function containsAny(columns: SQL[], terms: SQL[]): SQL[] {
  return columns.flatMap((column) =>
    terms.map((term) => sql`${column} LIKE '%' || ${term} || '%'`),
  );
}

const AlternativeFuzzy = {
  INDEXED: 'indexed',
  EXPLICIT: 'explicit',
} as const;

type AlternativeFuzzy = (typeof AlternativeFuzzy)[keyof typeof AlternativeFuzzy];

function alternativeTitlesResemble(term: SQL, alternativeTitles: SQL, how: AlternativeFuzzy): SQL {
  return how === AlternativeFuzzy.INDEXED
    ? sql`${term} <% ${alternativeTitles}`
    : sql`word_similarity(${term}, ${alternativeTitles}) >= ${numericLiteral(ALT_TITLES_WORD_SIMILARITY_THRESHOLD)}`;
}

function titleCandidates(
  query: TitleSearchQuery,
  mode: TitleSearchMode,
  alternativeFuzzy: AlternativeFuzzy,
): SQL {
  const title = norm(mediaItems.title);
  const originalTitle = norm(mediaItems.originalTitle);
  const alternativeTitles = norm(joinedAlternativeTitles);
  const whole = norm(query.text);
  const wholeBare = bare(query.text);

  if (mode === TitleSearchMode.FUZZY) {
    return sql`(${title} % ${wholeBare} OR ${originalTitle} % ${wholeBare} OR ${alternativeTitlesResemble(wholeBare, alternativeTitles, alternativeFuzzy)})`;
  }
  if (query.isShort) {
    return sql`(${title} LIKE ${whole} || '%' OR ${originalTitle} LIKE ${whole} || '%')`;
  }
  const texts = [query.text, ...(query.yearlessText === null ? [] : [query.yearlessText])];
  const terms = texts.flatMap((text) => [norm(text), bare(text)]);
  return sql`(${sql.join(containsAny([title, originalTitle, alternativeTitles], terms), sql` OR `)})`;
}

export function catalogTitleCandidates(query: TitleSearchQuery, mode: TitleSearchMode): SQL {
  return titleCandidates(query, mode, AlternativeFuzzy.INDEXED);
}

export interface TitleSearchScope {
  from: SQL;
  where: SQL | undefined;
}

const mediaItemReleaseYear = sql`extract(year from ${mediaItems.releaseDate})::int`;

function matchesInMode(query: TitleSearchQuery, mode: TitleSearchMode): SQL {
  return sql`(${titleCandidates(query, mode, AlternativeFuzzy.EXPLICIT)} AND EXISTS (${namedMatchSelect(mediaItemNames, mediaItemReleaseYear, query, mode)}))`;
}

function bestListMatch(search: string): SQL {
  const query = parseTitleSearchQuery(search);
  return sql`SELECT * FROM (${namedMatchSelect(mediaItemNames, mediaItemReleaseYear, query, TitleSearchMode.ANY)}) AS candidate ORDER BY ${bestMatchOrder} LIMIT 1`;
}

function listRelevance(search: string): SQL<number> {
  const relevance = titleMatchRelevance('best', mediaItems.voteCount, mediaItems.popularity);
  return sql<number>`(SELECT ${relevance} FROM (${bestListMatch(search)}) AS best)`;
}

const RELEVANCE_COLUMN = 'search_relevance';

export function titleSearchOrder(): SQL[] {
  return [sql.raw(`"${RELEVANCE_COLUMN}" DESC`), sql`${mediaItems.voteCount} DESC NULLS LAST`];
}

export function titleSearchRelevance(search: string | undefined): SQL.Aliased<number | null> {
  const relevance = search
    ? sql<number | null>`${listRelevance(search)}::float8`
    : sql<number | null>`NULL::float8`;
  return relevance.as(RELEVANCE_COLUMN);
}

export function titleSearchMatchedName(search: string | undefined): SQL<string | null> {
  if (!search) return sql<null>`NULL::text`;
  return sql<
    string | null
  >`(SELECT CASE WHEN name_kind = 1 THEN matched_name END FROM (${bestListMatch(search)}) AS best)`;
}

export interface ScopedTitleSearch {
  where: SQL | undefined;
  effectiveSearch?: string;
}

async function bestRelevanceInScope(
  executor: TitleSearchExecutor,
  scope: TitleSearchScope,
  match: SQL,
  search: string,
): Promise<number> {
  const scopeWhere = scope.where ? sql`${scope.where} AND ` : sql``;
  const rows = await executor.execute<{ best: number | null }>(
    sql`SELECT max(${listRelevance(search)})::float8 AS best FROM ${scope.from} WHERE ${scopeWhere}${match}`,
  );
  const best = Array.from(rows)
    .map((row) => row.best)
    .find((value) => value !== null);
  return best === undefined ? Number.NEGATIVE_INFINITY : Number(best);
}

interface ChosenTitleSearch {
  filter: SQL;
  effectiveSearch: string;
}

async function chooseTitleSearch(
  executor: TitleSearchExecutor,
  search: string,
  scope: TitleSearchScope,
): Promise<ChosenTitleSearch> {
  const query = parseTitleSearchQuery(search);
  if (!query.hasSearchableText) return { filter: sql`false`, effectiveSearch: search };
  const typedStrong = matchesInMode(query, TitleSearchMode.STRONG);
  if (query.isShort) return { filter: typedStrong, effectiveSearch: search };

  const typedBest = await bestRelevanceInScope(executor, scope, typedStrong, search);
  if (isConfidentScore(typedBest)) return { filter: typedStrong, effectiveSearch: search };

  const retyped = retypedQuery(query);
  if (retyped !== null) {
    const retypedStrong = matchesInMode(retyped, TitleSearchMode.STRONG);
    const retypedBest = await bestRelevanceInScope(executor, scope, retypedStrong, retyped.text);
    if (prefersRetypedScore(typedBest, retypedBest)) {
      return { filter: retypedStrong, effectiveSearch: retyped.text };
    }
  }
  if (typedBest > Number.NEGATIVE_INFINITY) return { filter: typedStrong, effectiveSearch: search };
  return { filter: await fuzzyNearBest(executor, scope, search), effectiveSearch: search };
}

async function fuzzyNearBest(
  executor: TitleSearchExecutor,
  scope: TitleSearchScope,
  search: string,
): Promise<SQL> {
  const fuzzy = matchesInMode(parseTitleSearchQuery(search), TitleSearchMode.FUZZY);
  const best = await bestRelevanceInScope(executor, scope, fuzzy, search);
  if (best === Number.NEGATIVE_INFINITY) return sql`false`;
  return sql`(${fuzzy} AND ${listRelevance(search)} >= ${numericLiteral(weakMatchFloor(best))})`;
}

export async function scopedTitleSearch(
  executor: TitleSearchExecutor,
  scope: TitleSearchScope,
  search: string | undefined,
): Promise<ScopedTitleSearch> {
  if (!search) return { where: scope.where };
  const chosen = await chooseTitleSearch(executor, search, scope);
  return {
    where: scope.where ? and(scope.where, chosen.filter) : chosen.filter,
    effectiveSearch: chosen.effectiveSearch,
  };
}

export async function applyTitleSearchSettings(executor: TitleSearchExecutor): Promise<void> {
  await executor.execute(
    sql`SELECT set_config('pg_trgm.word_similarity_threshold', ${String(ALT_TITLES_WORD_SIMILARITY_THRESHOLD)}, true)`,
  );
}
