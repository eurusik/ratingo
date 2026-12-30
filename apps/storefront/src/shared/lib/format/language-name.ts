import type { Locale } from '@/shared/i18n';
import { capitalizeFirst } from './text';

export function languageName(language: string, locale: Locale): string {
  try {
    const names = new Intl.DisplayNames([locale], { type: 'language' });
    return capitalizeFirst(names.of(language) ?? language, locale);
  } catch {
    return language.toUpperCase();
  }
}
