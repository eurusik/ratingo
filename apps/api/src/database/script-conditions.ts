import { sql, type SQL } from 'drizzle-orm';

const LATIN_AND_BASIC = '[\\u0001-\\u024F\\u1E00-\\u1EFF]';

export function hasNonLatinLetter(text: SQL): SQL {
  return sql`(regexp_replace(coalesce(${text}, ''), ${LATIN_AND_BASIC}, '', 'g') ~ '[[:alpha:]]')`;
}
