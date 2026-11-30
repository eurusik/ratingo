import { createI18n, DEFAULT_LOCALE, type Locale } from '@ratingo/web-core/i18n';
import en from './locales/en.json';
import uk from './locales/uk.json';

export type Dictionary = typeof uk;

const DICTIONARIES: Record<Locale, Dictionary> = { uk, en };
const LOCALE_STORAGE_KEY = 'ratingo-setup-locale';

export const LOCALE_NAMES: Record<Locale, string> = { uk: 'Українська', en: 'English' };

export const getDictionary = (locale: Locale): Dictionary => DICTIONARIES[locale];

export const otherLocale = (locale: Locale): Locale => (locale === 'uk' ? 'en' : 'uk');

const isLocale = (value: string | null): value is Locale => value === 'uk' || value === 'en';

type LocaleStorage = () => Pick<Storage, 'getItem' | 'setItem'>;

const browserStorage: LocaleStorage = () => globalThis.localStorage;

export function readStoredLocale(storage: LocaleStorage = browserStorage): Locale {
  try {
    const stored = storage().getItem(LOCALE_STORAGE_KEY);
    return isLocale(stored) ? stored : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

export function storeLocale(locale: Locale, storage: LocaleStorage = browserStorage): boolean {
  try {
    storage().setItem(LOCALE_STORAGE_KEY, locale);
    return true;
  } catch {
    return false;
  }
}

export function interpolate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}

export const { I18nProvider, useTranslation } = createI18n<Dictionary>();
export type { Locale };
