import { toUkrainianLayout, typedInLatinLayout } from './keyboard-layout';

export interface TitleSearchQuery {
  text: string;
  yearlessText: string | null;
  year: number | null;
  isShort: boolean;
  usesUnspacedScript: boolean;
  hasSearchableText: boolean;
  layoutText: string | null;
}

export const TITLE_SEARCH_LIMITS = {
  SHORT_QUERY_LENGTH: 3,
  EARLIEST_RELEASE_YEAR: 1870,
  LATEST_RELEASE_YEAR: 2100,
} as const;

const TRAILING_YEAR = /^(.*\S)\s+(\d{4})$/u;
const APOSTROPHE_VARIANTS = /[ʼ’‘`´]/gu;
const SIGNIFICANT_CHARACTER = /[\p{L}\p{N}]/gu;
const UNSPACED_SCRIPT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

function significantLength(text: string): number {
  return text.match(SIGNIFICANT_CHARACTER)?.length ?? 0;
}

function isReleaseYear(year: number): boolean {
  return (
    year >= TITLE_SEARCH_LIMITS.EARLIEST_RELEASE_YEAR &&
    year <= TITLE_SEARCH_LIMITS.LATEST_RELEASE_YEAR
  );
}

export function parseTitleSearchQuery(raw: string): TitleSearchQuery {
  const text = raw.trim().replace(/\s+/gu, ' ').replace(APOSTROPHE_VARIANTS, "'");
  const yearMatch = TRAILING_YEAR.exec(text);
  const year = yearMatch ? Number(yearMatch[2]) : null;
  const yearlessText =
    yearMatch && year !== null && isReleaseYear(year) && significantLength(yearMatch[1]) > 0
      ? yearMatch[1]
      : null;
  return {
    text,
    yearlessText,
    year: yearlessText === null ? null : year,
    isShort: significantLength(text) < TITLE_SEARCH_LIMITS.SHORT_QUERY_LENGTH,
    hasSearchableText: significantLength(text) > 0,
    usesUnspacedScript: UNSPACED_SCRIPT.test(text),
    layoutText: typedInLatinLayout(text) ? toUkrainianLayout(text) : null,
  };
}

export function retypedQuery(query: TitleSearchQuery): TitleSearchQuery | null {
  return query.layoutText === null ? null : parseTitleSearchQuery(query.layoutText);
}
