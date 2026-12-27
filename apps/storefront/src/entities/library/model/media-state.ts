'use client';

import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { libraryApi, type UserMediaState, type ViewerMark } from '@/shared/api';
import { mediaStateKey, viewerMarkKey } from './library-keys';
import { viewerMarkOf } from './viewer-mark';

export interface MediaStateView {
  mediaState: UserMediaState | null;
  isResolving: boolean;
}

export function useMediaState(mediaItemId: string): MediaStateView {
  const { isAuthenticated, isLoading } = useAuth();
  const { data, isPending } = useQuery({
    queryKey: mediaStateKey(mediaItemId),
    queryFn: () => libraryApi.getMediaState(mediaItemId),
    enabled: isAuthenticated,
  });

  if (!isAuthenticated) return { mediaState: null, isResolving: isLoading };
  return { mediaState: data ?? null, isResolving: isPending };
}

type WatchChange = Pick<ViewerMark, 'state' | 'rewatch'>;

export interface MediaStateStore {
  read(mediaItemId: string): UserMediaState | null;
  write(mediaItemId: string, mediaState: UserMediaState | null): void;
  patch(mediaItemId: string, change: WatchChange): () => void;
  refresh(mediaItemId: string): void;
}

export function useMediaStateStore(): MediaStateStore {
  const queryClient = useQueryClient();

  return useMemo(
    () => ({
      read: (mediaItemId) =>
        queryClient.getQueryData<UserMediaState | null>(mediaStateKey(mediaItemId)) ?? null,
      write: (mediaItemId, mediaState) => {
        void queryClient.cancelQueries({ queryKey: mediaStateKey(mediaItemId) }, { revert: false });
        void queryClient.cancelQueries({ queryKey: viewerMarkKey(mediaItemId) }, { revert: false });
        queryClient.setQueryData(mediaStateKey(mediaItemId), mediaState);
        queryClient.setQueryData(viewerMarkKey(mediaItemId), viewerMarkOf(mediaState));
      },
      patch: (mediaItemId, change) => {
        const reverts = [mediaStateKey(mediaItemId), viewerMarkKey(mediaItemId)].map((queryKey) => {
          const known = queryClient.getQueryData<WatchChange | null>(queryKey);
          if (!known) return () => undefined;
          const { state, rewatch } = known;
          const put = (next: WatchChange) => {
            void queryClient.cancelQueries({ queryKey }, { revert: false });
            queryClient.setQueryData<WatchChange | null>(
              queryKey,
              (current) => current && { ...current, ...next },
            );
          };
          put(change);
          return () => put({ state, rewatch });
        });
        return () => reverts.forEach((revert) => revert());
      },
      refresh: (mediaItemId) => {
        void queryClient.invalidateQueries({ queryKey: mediaStateKey(mediaItemId) });
        void queryClient.invalidateQueries({ queryKey: viewerMarkKey(mediaItemId) });
      },
    }),
    [queryClient],
  );
}
