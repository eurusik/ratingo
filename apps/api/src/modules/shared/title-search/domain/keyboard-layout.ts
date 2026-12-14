const LATIN_KEYS = "qwertyuiop[]asdfghjkl;'zxcvbnm,.";
const UKRAINIAN_KEYS = 'йцукенгшщзхїфівапролджєячсмитьбю';

const UKRAINIAN_BY_LATIN_KEY = new Map(
  [...LATIN_KEYS].map((key, index) => [key, UKRAINIAN_KEYS[index]] as const),
);

const LATIN_LETTER = /[a-z]/iu;
const CYRILLIC_LETTER = /\p{Script=Cyrillic}/u;

export function typedInLatinLayout(text: string): boolean {
  return LATIN_LETTER.test(text) && !CYRILLIC_LETTER.test(text);
}

export function toUkrainianLayout(text: string): string {
  return [...text.toLowerCase()].map((key) => UKRAINIAN_BY_LATIN_KEY.get(key) ?? key).join('');
}
