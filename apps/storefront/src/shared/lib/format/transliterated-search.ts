export interface TextRange {
  start: number;
  end: number;
}

interface SearchKey {
  key: string;
  starts: number[];
  ends: number[];
}

export interface SearchableText {
  plain: SearchKey;
  folded: SearchKey;
}

export interface SearchQuery {
  plain: string;
  folded: string;
}

const CYRILLIC_TO_LATIN: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'h',
  ґ: 'g',
  д: 'd',
  е: 'e',
  є: 'ie',
  ж: 'zh',
  з: 'z',
  и: 'y',
  і: 'i',
  ї: 'i',
  й: 'i',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ь: '',
  ю: 'iu',
  я: 'ia',
  ё: 'io',
  ъ: '',
  ы: 'y',
  э: 'e',
};

const SOUND_PAIRS: Record<string, string> = {
  sh: 'š',
  ch: 'č',
  zh: 'ž',
  kh: 'h',
  th: 't',
  ph: 'f',
  ts: 'ç',
  tz: 'ç',
  ck: 'k',
  au: 'o',
  ou: 'u',
  oo: 'u',
  ee: 'i',
  ei: 'a',
  ey: 'a',
  ai: 'a',
  ay: 'a',
};

const SOUND_LETTERS: Record<string, string> = {
  j: 'dž',
  y: 'i',
  w: 'v',
  q: 'k',
  x: 'ks',
  c: 'k',
  g: 'h',
};

const APOSTROPHES = new Set(["'", '’', 'ʼ', '`']);
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;
const DIACRITICS = /\p{Diacritic}/gu;

function withoutDiacritics(char: string): string {
  return char.normalize('NFKD').replace(DIACRITICS, '');
}

function isSurrogate(unit: string): boolean {
  const code = unit.charCodeAt(0);
  return code >= 0xd800 && code <= 0xdfff;
}

class KeyBuilder {
  private readonly chars: string[] = [];
  private readonly starts: number[] = [];
  private readonly ends: number[] = [];

  constructor(private readonly mergesRepeats: boolean) {}

  push(text: string, start: number, end: number): void {
    for (let index = 0; index < text.length; index += 1) {
      const unit = text[index];
      const last = this.chars.length - 1;
      if (this.mergesRepeats && last >= 0 && this.chars[last] === unit && !isSurrogate(unit)) {
        this.ends[last] = end;
        continue;
      }
      this.chars.push(unit);
      this.starts.push(start);
      this.ends.push(end);
    }
  }

  build(): SearchKey {
    return { key: this.chars.join(''), starts: this.starts, ends: this.ends };
  }
}

function eachChar(text: string, visit: (lower: string, start: number, end: number) => void) {
  let start = 0;
  for (const char of text) {
    const end = start + char.length;
    visit(char.toLocaleLowerCase(), start, end);
    start = end;
  }
}

function plainKey(text: string): SearchKey {
  const builder = new KeyBuilder(false);
  eachChar(text, (lower, start, end) => builder.push(withoutDiacritics(lower), start, end));
  return builder.build();
}

function latinKey(text: string): SearchKey {
  const builder = new KeyBuilder(false);
  eachChar(text, (lower, start, end) => {
    if (APOSTROPHES.has(lower)) return;
    const latin = CYRILLIC_TO_LATIN[lower] ?? withoutDiacritics(lower);
    builder.push(LETTER_OR_DIGIT.test(lower) ? latin : ' ', start, end);
  });
  return builder.build();
}

function foldedKey(text: string): SearchKey {
  const latin = latinKey(text);
  const builder = new KeyBuilder(true);
  for (let index = 0; index < latin.key.length;) {
    const pair = SOUND_PAIRS[latin.key.slice(index, index + 2)];
    const width = pair === undefined ? 1 : 2;
    const char = latin.key[index];
    builder.push(
      pair ?? SOUND_LETTERS[char] ?? char,
      latin.starts[index],
      latin.ends[index + width - 1],
    );
    index += width;
  }
  return builder.build();
}

function findInKey({ key, starts, ends }: SearchKey, needle: string): TextRange | null {
  const index = key.indexOf(needle);
  if (index < 0) return null;
  return { start: starts[index], end: ends[index + needle.length - 1] };
}

export function toSearchableText(text: string): SearchableText {
  return { plain: plainKey(text), folded: foldedKey(text) };
}

export function toSearchQuery(query: string): SearchQuery | null {
  const plain = plainKey(query.trim()).key;
  const folded = foldedKey(query).key.trim();
  return plain === '' || folded === '' ? null : { plain, folded };
}

export function findSearchMatch(text: SearchableText, query: SearchQuery): TextRange | null {
  return findInKey(text.plain, query.plain) ?? findInKey(text.folded, query.folded);
}
