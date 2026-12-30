'use client';

import { cn } from '@ratingo/web-core/lib';
import { useTranslation } from '@/shared/i18n';
import { languageName } from '@/shared/lib';
import { LanguageFlag } from '@/shared/ui';

export const NO_TEXT_LANGUAGE = 'zxx';

interface PictureLanguageProps {
  language: string | null;
  className?: string;
}

export function PictureLanguage({ language, className }: PictureLanguageProps) {
  const { dict, locale } = useTranslation();
  if (!language) return null;
  const hasText = language !== NO_TEXT_LANGUAGE;

  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5', className)}>
      {hasText ? <LanguageFlag language={language} /> : null}
      <span className="truncate">
        {hasText ? languageName(language, locale) : dict.fixPicture.filter.noText}
      </span>
    </span>
  );
}
