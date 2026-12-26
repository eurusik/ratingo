import { sql, type SQL } from 'drizzle-orm';

import { ENGLISH_LANGUAGE_CODE } from '@/common/constants';
import { CYRILLIC_LETTER_CLASS } from '@/common/constants/cyrillic-script.constants';
import {
  LATIN_CHARACTER_CLASS,
  NON_LATIN_SCRIPT_LANGUAGES,
} from '@/common/constants/latin-script.constants';

export function hasNonLatinLetter(text: SQL): SQL {
  return sql`(regexp_replace(coalesce(${text}, ''), ${LATIN_CHARACTER_CLASS}, '', 'g') ~ '[[:alpha:]]')`;
}

export function hasCyrillicLetter(text: SQL): SQL {
  return sql`(${text} ~ ${CYRILLIC_LETTER_CLASS})`;
}

export function sourceNameLanguage(name: SQL, showLanguage: SQL): SQL {
  const nonLatinLanguages = sql.join(
    NON_LATIN_SCRIPT_LANGUAGES.map((language) => sql`${language}`),
    sql`, `,
  );
  return sql`CASE
    WHEN lower(btrim(${showLanguage})) IN (${nonLatinLanguages}) AND NOT ${hasNonLatinLetter(name)}
    THEN ${ENGLISH_LANGUAGE_CODE}::text
    ELSE ${showLanguage}
  END`;
}
