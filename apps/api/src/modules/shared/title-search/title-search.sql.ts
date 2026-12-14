import { type SQL, type SQLWrapper, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import type * as schema from '@/database/schema';
import { mediaItems } from '@/database/schema';

import { escapeLikePattern } from './like-escape';

const ALT_TITLES_WORD_SIMILARITY_THRESHOLD = 0.3;

const TITLE_FUZZY_MIN_LENGTH = 3;

export interface TitleSearchPatterns {
  term: string;
  prefix: string;
  wordPrefix: string;
  substring: string;
}

type Database = PostgresJsDatabase<typeof schema>;
type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
export type TitleSearchExecutor = Database | Transaction;

export function buildTitleSearchPatterns(query: string): TitleSearchPatterns {
  const term = query.trim();
  const escaped = escapeLikePattern(term);
  return {
    term,
    prefix: `${escaped}%`,
    wordPrefix: `% ${escaped}%`,
    substring: `%${escaped}%`,
  };
}

const joinedAlternativeTitles = sql`COALESCE(immutable_array_to_string(${mediaItems.alternativeTitles}, ' '), '')`;

export function containsTerm(text: SQLWrapper, { substring }: TitleSearchPatterns): SQL {
  return sql`${text} ILIKE ${substring}`;
}

function resemblesTerm(text: SQLWrapper, { term }: TitleSearchPatterns): SQL {
  return sql`${text} % ${term}`;
}

export function nameMatches(name: SQLWrapper, patterns: TitleSearchPatterns): SQL {
  return sql`(${containsTerm(name, patterns)} OR ${resemblesTerm(name, patterns)})`;
}

function alternativeTitlesMayMatch(patterns: TitleSearchPatterns): SQL {
  return sql`(${containsTerm(joinedAlternativeTitles, patterns)} OR ${patterns.term} <% ${joinedAlternativeTitles})`;
}

export function titleCandidateFilter(patterns: TitleSearchPatterns): SQL {
  return sql`(
    ${nameMatches(mediaItems.title, patterns)}
    OR ${nameMatches(mediaItems.originalTitle, patterns)}
    OR ${alternativeTitlesMayMatch(patterns)}
  )`;
}

function titleSubstringFilter(patterns: TitleSearchPatterns): SQL {
  return sql`(
    ${containsTerm(mediaItems.title, patterns)}
    OR ${containsTerm(mediaItems.originalTitle, patterns)}
    OR ${containsTerm(joinedAlternativeTitles, patterns)}
  )`;
}

export function titleSearchFilter(query: string): SQL {
  const patterns = buildTitleSearchPatterns(query);
  return patterns.term.length >= TITLE_FUZZY_MIN_LENGTH
    ? titleCandidateFilter(patterns)
    : titleSubstringFilter(patterns);
}

export async function applyTitleSearchSettings(executor: TitleSearchExecutor): Promise<void> {
  await executor.execute(
    sql`SELECT set_config('pg_trgm.word_similarity_threshold', ${String(ALT_TITLES_WORD_SIMILARITY_THRESHOLD)}, true)`,
  );
}

export function withTitleSearch<T>(
  db: Database,
  search: string | undefined,
  run: (executor: TitleSearchExecutor) => Promise<T>,
): Promise<T> {
  if (!search) return run(db);
  return db.transaction(async (tx) => {
    await applyTitleSearchSettings(tx);
    return run(tx);
  });
}
