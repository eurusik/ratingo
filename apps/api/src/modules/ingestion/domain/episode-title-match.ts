import { SEGMENT_SEPARATOR } from './constants/episode-alignment.constants';

const PARENTHESES = /\([^)]*\)|\[[^\]]*\]/g;
const PART_MARKER =
  /(?<![\p{L}\p{N}])(?:(?:part|pt|teil|часть|частина)\.?\s*(?:\d+|one|two|three|i{1,3})|\d+\s*(?:part|часть|частина))(?![\p{L}\p{N}])/giu;
const PART_NUMBER = new RegExp(`${PART_MARKER.source}|\\(\\d+\\)`, 'iu');
const NUMERAL = /\d+|one|two|three|i{1,3}(?!\p{L})/iu;
const DIGIT_OF_WORD: Readonly<Record<string, string>> = {
  one: '1',
  i: '1',
  two: '2',
  ii: '2',
  three: '3',
  iii: '3',
};
const AMPERSAND = /&/g;
const LEADING_ARTICLE = /^\s*the\s+/;
const NON_ALPHANUMERIC = /[^\p{L}\p{N}]/gu;
const LATIN_LETTER = /[a-z]/;
const PLACEHOLDER_KEY =
  /^(?:episode|episodio|episódio|épisode|ep|chapter|capitulo|capítulo|folge|odcinek|aflevering|afsnit|avsnitt|jakso|puntata|bölüm|bolum|tập|tap|day|день|серія|серия|епізод|эпизод|випуск|выпуск|part|часть|частина)?\d+$|^第\d+[話话集回]$/u;
const MIN_COMPARABLE_KEY_LENGTH = 2;

export interface TitleKey {
  key: string;
  latin: boolean;
  bigrams: Float64Array;
}

const CODE_POINT_RANGE = 0x110000;

function bigramsOf(key: string): Float64Array {
  const codes = [...key].map((char) => char.codePointAt(0) ?? 0);
  const bigrams = new Float64Array(Math.max(codes.length - 1, 0));
  for (let index = 0; index < bigrams.length; index++) {
    bigrams[index] = codes[index] * CODE_POINT_RANGE + codes[index + 1];
  }
  return bigrams.sort();
}

export function normalizedTitle(title: string | null | undefined): string {
  return (title ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(AMPERSAND, ' and ')
    .replace(PARENTHESES, ' ')
    .replace(PART_MARKER, ' ')
    .replace(LEADING_ARTICLE, '')
    .replace(NON_ALPHANUMERIC, '');
}

export function isPlaceholderTitle(title: string | null | undefined): boolean {
  const key = normalizedTitle(title);
  return key === '' || PLACEHOLDER_KEY.test(key);
}

export function titleKeyOf(title: string | null | undefined): TitleKey | null {
  const key = normalizedTitle(title);
  if ([...key].length < MIN_COMPARABLE_KEY_LENGTH || PLACEHOLDER_KEY.test(key)) return null;
  return { key, latin: LATIN_LETTER.test(key), bigrams: bigramsOf(key) };
}

function partNumberOf(title: string): string | null {
  const marker = PART_NUMBER.exec(title)?.[0] ?? '';
  const numeral = NUMERAL.exec(marker)?.[0].toLowerCase();
  return numeral ? (DIGIT_OF_WORD[numeral] ?? String(Number(numeral))) : null;
}

export function namesOfTitle(title: string | null | undefined): string[] {
  const key = titleKeyOf(title)?.key;
  if (!title || !key) return [];
  const part = partNumberOf(title);
  return part ? [key, `${key} ${part}`] : [key];
}

export function titleSimilarity(a: TitleKey, b: TitleKey): number {
  if (a.key === b.key) return 1;
  const total = a.bigrams.length + b.bigrams.length;
  if (total === 0) return 0;
  let shared = 0;
  let left = 0;
  let right = 0;
  while (left < a.bigrams.length && right < b.bigrams.length) {
    const difference = a.bigrams[left] - b.bigrams[right];
    if (difference === 0) {
      shared++;
      left++;
      right++;
    } else if (difference < 0) {
      left++;
    } else {
      right++;
    }
  }
  return (2 * shared) / total;
}

export function segmentTitles(title: string | null | undefined): string[] {
  const segments = (title ?? '').split(SEGMENT_SEPARATOR).map((segment) => segment.trim());
  return segments.length > 1 && segments.every(Boolean) ? segments : [];
}
