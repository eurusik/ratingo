'use client';

import { usePublishedText } from '@/features/fix-text';
import { detailsHeroTitleClass, GLASS_BAR_PAGE_TITLE } from '@/shared/ui';

interface TitleTextProps {
  mediaItemId: string;
  title: string;
}

export function TitleText({ mediaItemId, title }: TitleTextProps) {
  return usePublishedText({ mediaItemId }, 'media.title', title) ?? title;
}

export function HeroTitle({ mediaItemId, title }: TitleTextProps) {
  const shown = usePublishedText({ mediaItemId }, 'media.title', title) ?? title;

  return (
    <h1 {...GLASS_BAR_PAGE_TITLE} className={detailsHeroTitleClass(shown)}>
      {shown}
    </h1>
  );
}
