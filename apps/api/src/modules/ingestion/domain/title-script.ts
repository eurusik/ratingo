import { LATIN_CHARACTER_CLASS } from '@/common/constants/latin-script.constants';

const LATIN_CHARACTERS = new RegExp(LATIN_CHARACTER_CLASS, 'gu');
const ALPHABETIC = /\p{Alphabetic}/u;

export function hasNonLatinLetter(text: string | null | undefined): boolean {
  return !!text && ALPHABETIC.test(text.replace(LATIN_CHARACTERS, ''));
}

export function isSameTitle(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function needsEnglishTitle(
  title: string,
  originalTitle: string | null | undefined,
): boolean {
  return !!originalTitle && hasNonLatinLetter(originalTitle) && !isSameTitle(title, originalTitle);
}
