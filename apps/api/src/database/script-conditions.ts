import { sql, type SQL } from 'drizzle-orm';

import { LATIN_CHARACTER_CLASS } from '@/common/constants/latin-script.constants';

export function hasNonLatinLetter(text: SQL): SQL {
  return sql`(regexp_replace(coalesce(${text}, ''), ${LATIN_CHARACTER_CLASS}, '', 'g') ~ '[[:alpha:]]')`;
}
