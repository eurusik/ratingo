'use client';

import { useRouter } from 'next/navigation';
import { useTitleImport } from '@/entities/media';
import { mediaRoute } from '@/shared/config';
import { navigateForward, track } from '@/shared/lib';
import { rememberTitle } from './recent-titles';
import type { SearchTitle } from './search-title';

export function useOpenTitle(onOpened: () => void) {
  const router = useRouter();
  const { titleImport, start, cancel } = useTitleImport<SearchTitle>();

  const navigate = (title: SearchTitle, slug: string) => {
    rememberTitle({ ...title, slug });
    onOpened();
    void navigateForward(() => router.push(mediaRoute(title.type, slug)));
  };

  const open = (title: SearchTitle) => {
    if (title.isInCatalog && title.slug) {
      track('open_title', { origin: 'search', media_type: title.type, in_catalog: true });
      navigate(title, title.slug);
    } else if (title.tmdbId !== undefined) {
      track('open_title', { origin: 'search', media_type: title.type, in_catalog: false });
      start(title, title.tmdbId, (slug) => navigate(title, slug));
    }
  };

  return { open, titleImport, cancelImport: cancel };
}
