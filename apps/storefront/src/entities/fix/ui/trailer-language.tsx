'use client';

import { cn } from '@ratingo/web-core/lib';
import { useTranslation, type Dictionary, type Locale } from '@/shared/i18n';
import { languageName } from '@/shared/lib';
import { LanguageFlag } from '@/shared/ui';
import { NO_TEXT_LANGUAGE } from './picture-language';

export const OTHER_LANGUAGE = 'und';

function hasFlag(language: string): boolean {
  return language !== NO_TEXT_LANGUAGE && language !== OTHER_LANGUAGE;
}

export function trailerLanguageName(language: string, dict: Dictionary, locale: Locale): string {
  if (language === NO_TEXT_LANGUAGE) return dict.fixTrailer.languages.none;
  if (language === OTHER_LANGUAGE) return dict.fixTrailer.languages.other;
  return languageName(language, locale);
}

interface TrailerLanguageProps {
  language: string;
  size?: 'caption' | 'list';
  className?: string;
}

export function TrailerLanguage({ language, size, className }: TrailerLanguageProps) {
  const { dict, locale } = useTranslation();

  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5', className)}>
      {hasFlag(language) ? <LanguageFlag language={language} size={size} /> : null}
      <span className="truncate">{trailerLanguageName(language, dict, locale)}</span>
    </span>
  );
}
