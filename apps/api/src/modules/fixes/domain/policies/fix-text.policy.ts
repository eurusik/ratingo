import { RUSSIAN_ONLY_LETTERS } from '@/modules/shared/episode-text';

const LINE_BREAKS = /\r\n?|[\v\f\u0085\u2028\u2029]/g;
const EMOJI_JOINER =
  /(?<=\p{Extended_Pictographic}(?:\ufe0f|\p{Emoji_Modifier})?)\u200d(?=\p{Extended_Pictographic})/u;
const INVISIBLE = new RegExp(`(?![\\n\\t]|${EMOJI_JOINER.source})[\\p{Cc}\\p{Cf}\\p{Cs}]`, 'gu');
const SPACES_IN_LINE = /[^\S\n]+/g;
const SPACES_AROUND_BREAK = / ?\n ?/g;
const EXTRA_BREAKS = /\n{3,}/g;
const ANY_SPACES = /\s+/g;

const NOTHING_VISIBLE = /^[\s\p{M}\p{Default_Ignorable_Code_Point}\u2800]*$/u;

const LINK_START = /[a-z][a-z\d+.-]*:\/\/|\bwww\./i;
const DOMAIN =
  /[a-z\d-]\.(?:com|net|org|info|biz|ua|ru|su|by|kz|eu|pl|uk|us|io|me|tv|cc|gg|ly|co|app|site|online|store|shop|club|top|xyz|link|live|pro|bet|win|casino|games?)(?![\p{L}\d-])/iu;
const EMAIL = /[^\s@]@[^\s@.]+\.[^\s@]/;
const PHONE = /\+\d(?:[\s().-]*\d){9,13}(?!\d)|(?<!\d)\(?0\d{2}\)?(?:[\s.-]?\d){7}(?!\d)/;
const RUSSIAN_ONLY_LETTER = new RegExp(`[${RUSSIAN_ONLY_LETTERS}]`);

function cleanCharacters(raw: string): string {
  return raw.replace(LINE_BREAKS, '\n').replace(INVISIBLE, '').normalize('NFC');
}

export function cleanSingleLine(raw: string): string {
  return cleanCharacters(raw).replace(ANY_SPACES, ' ').trim();
}

export function cleanParagraphs(raw: string): string {
  return cleanCharacters(raw)
    .replace(SPACES_IN_LINE, ' ')
    .replace(SPACES_AROUND_BREAK, '\n')
    .replace(EXTRA_BREAKS, '\n\n')
    .trim();
}

export function isBlank(text: string): boolean {
  return NOTHING_VISIBLE.test(text);
}

export function countCharacters(text: string): number {
  return [...text].length;
}

export function hasContacts(text: string): boolean {
  return [LINK_START, DOMAIN, EMAIL, PHONE].some((pattern) => pattern.test(text));
}

export function hasRussianLetters(text: string): boolean {
  return RUSSIAN_ONLY_LETTER.test(text);
}
