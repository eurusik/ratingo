import type { Locale } from '@/shared/i18n';

type Script = 'Latin' | 'Cyrillic';

const LOCALE_SCRIPT: Record<Locale, Script> = {
  uk: 'Cyrillic',
  en: 'Latin',
};

const SHOWS_READER_SCRIPT_ORIGINALS = false;

const WORLD_SCRIPT: Script = 'Latin';

const FALLBACK_ORIGINAL_LANGUAGE = 'en';

const UNKNOWN_LANGUAGE = 'xx';

const LANGUAGE_ALIASES: Readonly<Record<string, string>> = { cn: 'zh' };

const NON_LATIN_LANGUAGES: ReadonlySet<string> = new Set([
  'am',
  'ar',
  'be',
  'bg',
  'bn',
  'bo',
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
]);

const LETTER = /\p{L}/u;

export function readableScriptsFor(locale: Locale, showsReaderScript: boolean): Script[] {
  const own = LOCALE_SCRIPT[locale];
  return own === WORLD_SCRIPT || !showsReaderScript ? [WORLD_SCRIPT] : [WORLD_SCRIPT, own];
}

const unreadableLetterByLocale = new Map<Locale, RegExp>();

function unreadableLetter(locale: Locale): RegExp {
  const cached = unreadableLetterByLocale.get(locale);
  if (cached) return cached;
  const scripts = readableScriptsFor(locale, SHOWS_READER_SCRIPT_ORIGINALS)
    .map((script) => `\\p{Script=${script}}`)
    .join('');
  const pattern = new RegExp(`(?=\\p{L})[^${scripts}]`, 'u');
  unreadableLetterByLocale.set(locale, pattern);
  return pattern;
}

export function originalTitleLang(language?: string | null): string {
  const code = language?.trim().toLowerCase();
  if (!code || code === UNKNOWN_LANGUAGE) return FALLBACK_ORIGINAL_LANGUAGE;
  const canonical = LANGUAGE_ALIASES[code] ?? code;
  return NON_LATIN_LANGUAGES.has(canonical) ? FALLBACK_ORIGINAL_LANGUAGE : canonical;
}

function isReadable(text: string, locale: Locale): boolean {
  return LETTER.test(text) && !unreadableLetter(locale).test(text);
}

function sameTitle(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function shownOriginalTitle(
  title: string,
  originalTitle: string | null | undefined,
  locale: Locale,
): string | undefined {
  const original = originalTitle?.trim();
  if (!original || sameTitle(title, original)) return undefined;
  return isReadable(original, locale) ? original : undefined;
}
