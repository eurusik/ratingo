'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useTitleImport, type ImportingTitle } from '@/entities/media';
import { mediaRoute } from '@/shared/config';
import { navigateForward, track } from '@/shared/lib';
import { refetchPeopleCatalog } from './person-queries';

export interface MissingTitle extends ImportingTitle {
  tmdbId: number;
}

export function useOpenMissingTitle() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { titleImport, start, cancel } = useTitleImport<MissingTitle>();

  const open = useCallback(
    (title: MissingTitle) => {
      track('open_title', { origin: 'person', media_type: title.type, in_catalog: false });
      start(title, title.tmdbId, (slug) => {
        void refetchPeopleCatalog(queryClient);
        void navigateForward(() => router.push(mediaRoute(title.type, slug)));
      });
    },
    [queryClient, router, start],
  );

  return { open, titleImport, cancel };
}
