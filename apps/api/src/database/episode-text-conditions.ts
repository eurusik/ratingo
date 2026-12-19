import { sql, type SQL } from 'drizzle-orm';

import {
  PLACEHOLDER_EPISODE_TITLE_PATTERN,
  RUSSIAN_ONLY_LETTERS,
  SOURCE_PLACEHOLDER_EPISODE_TITLE_PATTERN,
  UKRAINIAN_LETTERS,
} from '@/modules/shared/episode-text';

const UKRAINIAN_LETTER = `[${UKRAINIAN_LETTERS}]`;
const NON_UKRAINIAN_LETTER = `[^${UKRAINIAN_LETTERS}]`;
const RUSSIAN_ONLY_LETTER = `[${RUSSIAN_ONLY_LETTERS}]`;
const NON_LETTER = '[^[:alpha:]]';

export function hasUkrainianText(text: SQL): SQL {
  const value = sql`coalesce(${text}, '')`;
  const ukrainian = sql`length(regexp_replace(${value}, ${NON_UKRAINIAN_LETTER}, '', 'g'))`;
  const letters = sql`length(regexp_replace(${value}, ${NON_LETTER}, '', 'g'))`;
  const notRussian = sql`${value} !~ ${RUSSIAN_ONLY_LETTER}`;
  const mostlyUkrainian = sql`${ukrainian} > 0 AND ${ukrainian} * 2 >= ${letters}`;
  return sql`(${notRussian} AND ${mostlyUkrainian})`;
}

export function hasUkrainianEpisodeTitle(title: SQL): SQL {
  const value = sql`coalesce(${title}, '')`;
  return sql`(${value} !~ ${RUSSIAN_ONLY_LETTER} AND ${value} ~ ${UKRAINIAN_LETTER} AND ${value} !~ ${PLACEHOLDER_EPISODE_TITLE_PATTERN})`;
}

export function isSourceEpisodeTitle(title: SQL): SQL {
  const value = sql`btrim(coalesce(${title}, ''))`;
  return sql`(${value} <> '' AND ${value} !~* ${SOURCE_PLACEHOLDER_EPISODE_TITLE_PATTERN} AND ${value} !~ ${PLACEHOLDER_EPISODE_TITLE_PATTERN})`;
}
