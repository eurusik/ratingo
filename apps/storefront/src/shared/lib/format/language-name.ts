import type { Locale } from '@/shared/i18n';
import { capitalizeFirst } from './text';

const CANTONESE_ON_TMDB = 'cn';

const CANTONESE = 'yue';

export function languageName(language: string, locale: Locale): string {
  try {
    const names = new Intl.DisplayNames([locale], { type: 'language' });
    return capitalizeFirst(
      names.of(language === CANTONESE_ON_TMDB ? CANTONESE : language) ?? language,
      locale,
    );
  } catch {
    return language.toUpperCase();
  }
}
