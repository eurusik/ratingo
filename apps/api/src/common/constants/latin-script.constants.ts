const LATIN_CODE_POINT_RANGES: readonly (readonly [number, number])[] = [
  [0x0001, 0x036f],
  [0x1e00, 0x1eff],
  [0x2c60, 0x2c7f],
  [0xa720, 0xa7ff],
  [0xab30, 0xab6f],
  [0xff21, 0xff3a],
  [0xff41, 0xff5a],
];

function unicodeEscape(codePoint: number): string {
  return `\\u${codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
}

export const LATIN_CHARACTER_CLASS = `[${LATIN_CODE_POINT_RANGES.map(
  ([first, last]) => `${unicodeEscape(first)}-${unicodeEscape(last)}`,
).join('')}]`;

export const NON_LATIN_SCRIPT_LANGUAGES: readonly string[] = [
  'am',
  'ar',
  'be',
  'bg',
  'bn',
  'bo',
  'cn',
  'dv',
  'el',
  'fa',
  'gu',
  'he',
  'hi',
  'hy',
  'ja',
  'ka',
  'kk',
  'km',
  'kn',
  'ko',
  'ky',
  'lo',
  'mk',
  'ml',
  'mn',
  'mr',
  'my',
  'ne',
  'pa',
  'ps',
  'ru',
  'si',
  'sr',
  'ta',
  'te',
  'tg',
  'th',
  'ti',
  'uk',
  'ur',
  'yi',
  'zh',
];
