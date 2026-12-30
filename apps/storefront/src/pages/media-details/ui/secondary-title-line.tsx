'use client';

import { Skeleton } from '@heroui/react';
import { usePublishedText } from '@/features/fix-text';
import { useTranslation } from '@/shared/i18n';
import { secondaryTitle, type TitleNames } from '@/shared/lib';
import { ForeignText } from '@/shared/ui';

const SECONDARY_TITLE_BOX = '-mt-1 text-[15px] leading-snug md:-mt-1.5 md:text-xl';

export const SECONDARY_TITLE_LAYOUT = `${SECONDARY_TITLE_BOX} line-clamp-2 font-medium text-balance wrap-anywhere`;

interface SecondaryTitleLineProps extends TitleNames {
  mediaItemId: string;
}

export function SecondaryTitleLine({ mediaItemId, ...names }: SecondaryTitleLineProps) {
  const { locale } = useTranslation();
  const place = { mediaItemId };
  const title = usePublishedText(place, 'media.title', names.title) ?? names.title;
  const originalTitle = usePublishedText(place, 'media.originalTitle', names.originalTitle);
  const englishTitle = usePublishedText(place, 'media.englishTitle', names.englishTitle);
  const line = secondaryTitle({ ...names, title, originalTitle, englishTitle }, locale);
  if (!line) return null;
  return (
    <ForeignText
      as="p"
      lang={line.lang}
      className={`${SECONDARY_TITLE_LAYOUT} text-foreground/72 [text-shadow:0_0_12px_color-mix(in_oklab,var(--background)_80%,transparent)]`}
    >
      {line.text}
    </ForeignText>
  );
}

export function SecondaryTitleLineSkeleton() {
  return (
    <div className={`${SECONDARY_TITLE_BOX} flex h-[1lh] items-center`}>
      <Skeleton className="h-[0.75em] w-2/5 rounded-full opacity-60 md:w-1/3" />
    </div>
  );
}
