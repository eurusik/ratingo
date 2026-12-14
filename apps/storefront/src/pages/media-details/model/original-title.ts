const LETTER = /\p{L}/u;
const NON_LATIN_LETTER = /(?=\p{L})\P{Script=Latin}/u;

export const ORIGINAL_TITLE_LANG = 'en';

function isLatinScript(text: string): boolean {
  return LETTER.test(text) && !NON_LATIN_LETTER.test(text);
}

function sameTitle(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function shownOriginalTitle(
  title: string,
  originalTitle: string | null | undefined,
): string | undefined {
  const original = originalTitle?.trim();
  if (!original || sameTitle(title, original)) return undefined;
  return isLatinScript(original) ? original : undefined;
}
