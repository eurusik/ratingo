'use client';

import { useRouter } from 'next/navigation';
import { useTitleImport } from '@/entities/media';
import { mediaRoute } from '@/shared/config';
import { navigateForward, rememberArrivingTitle, track } from '@/shared/lib';
import { rememberTitle } from './recent-titles';
import type { SearchTitle } from './search-title';

export interface SearchPlacement {
  list: 'results' | 'recent' | 'popular';
  position: number;
}

export function useOpenTitle(onOpened: () => void) {
  const router = useRouter();
  const { titleImport, start, cancel } = useTitleImport<SearchTitle>();

  const navigate = (title: SearchTitle, slug: string) => {
    rememberTitle({ ...title, slug });
    const route = mediaRoute(title.type, slug);
    rememberArrivingTitle(route, {
      title: title.title,
      originalTitle: title.originalTitle,
      englishTitle: title.englishTitle,
    });
    onOpened();
    void navigateForward(() => router.push(route));
  };

  const trackOpen = (title: SearchTitle, inCatalog: boolean, placement?: SearchPlacement) => {
    track('open_title', {
      origin: 'search',
      media_type: title.type,
      in_catalog: inCatalog,
      position: placement?.position,
      list: placement?.list,
    });
  };

  const open = (title: SearchTitle, placement?: SearchPlacement) => {
    if (title.isInCatalog && title.slug) {
      trackOpen(title, true, placement);
      navigate(title, title.slug);
    } else if (title.tmdbId !== undefined) {
      trackOpen(title, false, placement);
      start(title, title.tmdbId, (slug) => navigate(title, slug));
    }
  };

  const retryImport = (title: SearchTitle) => {
    if (title.tmdbId !== undefined) start(title, title.tmdbId, (slug) => navigate(title, slug));
  };

  return { open, retryImport, titleImport, cancelImport: cancel };
}
