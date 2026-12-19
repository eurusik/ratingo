const NON_LATIN_LETTER = /(?=\p{L})\P{Script=Latin}/u;

export function hasNonLatinLetter(text: string | null | undefined): boolean {
  return !!text && NON_LATIN_LETTER.test(text);
}
