'use client';

import { useCallback } from 'react';
import { useAuth } from '@ratingo/web-core/auth';
import type { MediaType } from '@/shared/api';
import { useModeratedStills, usePrefetchModeratedStills } from '../fix-stills/use-moderated-stills';
import type { TitleStills } from './stills';
import { usePrefetchTitleStills, useTitleStills } from './use-title-stills';

export interface StillsOwner {
  mediaItemId: string;
  type: MediaType;
  slug: string;
}

export function hasMoreStills({ total, items }: TitleStills): boolean {
  return total > items.length;
}

export function useGalleryStills(
  { mediaItemId, type, slug }: StillsOwner,
  preview: TitleStills,
  isOpen: boolean,
) {
  const { canModerate } = useAuth();
  const isPublic = !canModerate && hasMoreStills(preview);
  const moderated = useModeratedStills(mediaItemId, isOpen && canModerate);
  const all = useTitleStills(type, slug, isOpen && isPublic);
  const { isError, isFetching, refetch } = canModerate ? moderated : all;
  const shown = moderated.data?.shown ?? all.data?.items ?? preview.items;

  return {
    moderated: moderated.data,
    stills: shown,
    total: moderated.data?.shown.length ?? all.data?.total ?? preview.total,
    hasFailed: isError && shown === preview.items,
    isRetrying: isFetching,
    retry: () => void refetch(),
  };
}

export function usePrefetchGalleryStills(
  { mediaItemId, type, slug }: StillsOwner,
  hasMore: boolean,
): () => void {
  const { canModerate } = useAuth();
  const prefetchModerated = usePrefetchModeratedStills(mediaItemId);
  const prefetchAll = usePrefetchTitleStills(type, slug);
  return useCallback(() => {
    if (canModerate) prefetchModerated();
    else if (hasMore) prefetchAll();
  }, [canModerate, hasMore, prefetchModerated, prefetchAll]);
}
