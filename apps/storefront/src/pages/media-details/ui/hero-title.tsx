'use client';

import { usePublishedValue } from '@/entities/fix';
import { detailsHeroTitleClass, GLASS_BAR_PAGE_TITLE } from '@/shared/ui';

interface TitleTextProps {
  mediaItemId: string;
  title: string;
}

export function TitleText({ mediaItemId, title }: TitleTextProps) {
  return usePublishedValue({ mediaItemId }, 'media.title', title) ?? title;
}

export function HeroTitle({ mediaItemId, title }: TitleTextProps) {
  const shown = usePublishedValue({ mediaItemId }, 'media.title', title) ?? title;

  return (
    <h1 {...GLASS_BAR_PAGE_TITLE} className={detailsHeroTitleClass(shown)}>
      {shown}
    </h1>
  );
}
