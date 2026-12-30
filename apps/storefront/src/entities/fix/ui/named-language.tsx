'use client';

import { cn } from '@ratingo/web-core/lib';
import { useTranslation, type Dictionary, type Locale } from '@/shared/i18n';
import { languageName } from '@/shared/lib';
import { LanguageFlag } from '@/shared/ui';

export const NO_TEXT_LANGUAGE = 'zxx';

export const OTHER_LANGUAGE = 'und';

export type LanguageUse = keyof Dictionary['fixLanguage']['none'];

export function hasLanguageFlag(language: string): boolean {
  return language !== NO_TEXT_LANGUAGE && language !== OTHER_LANGUAGE;
}

export function nameOfLanguage(
  language: string,
  use: LanguageUse,
  dict: Dictionary,
  locale: Locale,
): string {
  if (language === NO_TEXT_LANGUAGE) return dict.fixLanguage.none[use];
  if (language === OTHER_LANGUAGE) return dict.fixLanguage.other;
  return languageName(language, locale);
}

interface NamedLanguageProps {
  language: string;
  use: LanguageUse;
  size?: 'caption' | 'list';
  className?: string;
}

export function NamedLanguage({ language, use, size, className }: NamedLanguageProps) {
  const { dict, locale } = useTranslation();

  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5', className)}>
      {hasLanguageFlag(language) ? <LanguageFlag language={language} size={size} /> : null}
      <span className="truncate">{nameOfLanguage(language, use, dict, locale)}</span>
    </span>
  );
}
