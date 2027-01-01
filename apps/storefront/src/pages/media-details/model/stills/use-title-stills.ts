'use client';

import { useCallback } from 'react';
import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { catalogApi, type MediaType } from '@/shared/api';

const STILLS_STALE_MS = 10 * 60 * 1000;

function titleStillsQuery(type: MediaType, slug: string) {
  return queryOptions({
    queryKey: ['catalog', 'title-stills', type, slug] as const,
    queryFn: ({ signal }) => catalogApi.getStills(type, slug, signal),
    staleTime: STILLS_STALE_MS,
  });
}

export function useTitleStills(type: MediaType, slug: string, isEnabled: boolean) {
  return useQuery({ ...titleStillsQuery(type, slug), enabled: isEnabled });
}

export function usePrefetchTitleStills(type: MediaType, slug: string): () => void {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.prefetchQuery(titleStillsQuery(type, slug));
  }, [queryClient, type, slug]);
}
