'use client';

import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { libraryApi, type Viewing } from '@/shared/api';
import { viewingsKey } from './library-keys';

const FIRST_VIEWING = 1;

export function useViewings(mediaItemId: string, isEnabled: boolean): Viewing[] | undefined {
  const { isAuthenticated } = useAuth();
  const { data } = useQuery({
    queryKey: viewingsKey(mediaItemId),
    queryFn: () => libraryApi.getViewings(mediaItemId),
    enabled: isAuthenticated && isEnabled,
  });
  return isAuthenticated ? data : undefined;
}

export function useNextViewingNumber(): (mediaItemId: string) => number {
  const queryClient = useQueryClient();

  return useCallback(
    (mediaItemId) => {
      const viewings = queryClient.getQueryData<Viewing[]>(viewingsKey(mediaItemId)) ?? [];
      return Math.max(FIRST_VIEWING, ...viewings.map(({ number }) => number)) + 1;
    },
    [queryClient],
  );
}

export function useWriteViewings(): (mediaItemId: string, viewings: Viewing[]) => void {
  const queryClient = useQueryClient();

  return useCallback(
    (mediaItemId, viewings) => {
      const queryKey = viewingsKey(mediaItemId);
      void queryClient.cancelQueries({ queryKey }, { revert: false });
      queryClient.setQueryData(queryKey, viewings);
    },
    [queryClient],
  );
}
