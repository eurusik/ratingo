'use client';

import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { libraryApi, type MediaSaveStatus } from '@/shared/api';
import { createBatchLoader } from '@/shared/lib';
import { MAX_IDS_PER_REQUEST, saveStatusKey } from './library-keys';

export const NOT_SAVED: MediaSaveStatus = { isForLater: false, isConsidering: false };

const saveStatusLoader = createBatchLoader(
  (ids) => libraryApi.getSaveStatuses(ids),
  MAX_IDS_PER_REQUEST,
);

export function isSaved(status: MediaSaveStatus): boolean {
  return status.isForLater || status.isConsidering;
}

function useSaveStatusQuery(mediaItemId: string) {
  const { isAuthenticated } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: saveStatusKey(mediaItemId),
    queryFn: async () => (await saveStatusLoader.load(mediaItemId)) ?? NOT_SAVED,
    enabled: isAuthenticated,
  });
  return { status: isAuthenticated ? (data ?? NOT_SAVED) : NOT_SAVED, isLoading };
}

export function useSaveStatus(mediaItemId: string): MediaSaveStatus {
  return useSaveStatusQuery(mediaItemId).status;
}

export function useIsSaveStatusLoading(mediaItemId: string): boolean {
  return useSaveStatusQuery(mediaItemId).isLoading;
}

export interface LibraryStore {
  read(mediaItemId: string): MediaSaveStatus;
  write(mediaItemId: string, status: MediaSaveStatus): void;
  refresh(mediaItemId: string): void;
}

export function useLibraryStore(): LibraryStore {
  const queryClient = useQueryClient();

  return useMemo(
    () => ({
      read: (mediaItemId) =>
        queryClient.getQueryData<MediaSaveStatus>(saveStatusKey(mediaItemId)) ?? NOT_SAVED,
      write: (mediaItemId, status) => {
        const queryKey = saveStatusKey(mediaItemId);
        void queryClient.cancelQueries({ queryKey }, { revert: false });
        queryClient.setQueryData(queryKey, status);
      },
      refresh: (mediaItemId) => {
        void queryClient.invalidateQueries({ queryKey: saveStatusKey(mediaItemId) });
      },
    }),
    [queryClient],
  );
}
