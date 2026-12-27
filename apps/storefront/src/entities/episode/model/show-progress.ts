'use client';

import { useMemo } from 'react';
import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { episodeProgressApi, type ActiveRewatch, type ShowProgress } from '@/shared/api';
import {
  applyWatchChange,
  restartedProgress,
  watchedEpisodeIds,
  type WatchChange,
} from './progress';
import type { Season } from './season';
import { EPISODE_PROGRESS_QUERY_KEY, UP_NEXT_QUERY_KEY } from './watch-cache';

function showProgressKey(userId: string | null, showId: string) {
  return [...EPISODE_PROGRESS_QUERY_KEY, userId, showId] as const;
}

function watchMutationKey(showId: string) {
  return [...EPISODE_PROGRESS_QUERY_KEY, 'watch', showId] as const;
}

export function showWatchScope(showId: string) {
  return { id: watchMutationKey(showId).join(':') };
}

export interface ShowProgressView {
  watched: ReadonlySet<string>;
  rewatch: ShowProgress['rewatch'];
  canTrack: boolean;
  isResolving: boolean;
}

export function useShowProgress(showId: string | undefined): ShowProgressView {
  const { user, isAuthenticated, isLoading } = useAuth();
  const userId = user?.id ?? null;
  const canTrack = isAuthenticated && userId !== null && showId !== undefined;
  const { data, isPending } = useQuery({
    queryKey: showProgressKey(userId, showId ?? ''),
    queryFn: canTrack ? () => episodeProgressApi.getShowProgress(showId) : skipToken,
  });
  const watched = useMemo(() => watchedEpisodeIds(data), [data]);

  return {
    watched,
    rewatch: data?.rewatch ?? null,
    canTrack: canTrack && data !== undefined,
    isResolving: isLoading || (canTrack && isPending),
  };
}

function sendWatchChange({ episodeIds, watched }: WatchChange): Promise<void> {
  if (episodeIds.length === 1) {
    const [episodeId] = episodeIds;
    return watched
      ? episodeProgressApi.markWatched(episodeId)
      : episodeProgressApi.markUnwatched(episodeId);
  }
  return watched
    ? episodeProgressApi.markManyWatched(episodeIds)
    : episodeProgressApi.markManyUnwatched(episodeIds);
}

export function setEpisodeWatched(episodeId: string, watched: boolean): Promise<void> {
  return sendWatchChange({ episodeIds: [episodeId], watched });
}

export interface ShowRestart {
  restart: (rewatch: ActiveRewatch) => () => void;
  hasPendingMarks: () => boolean;
}

export function useShowRestart(showId: string | undefined): ShowRestart {
  const queryClient = useQueryClient();
  const userId = useAuth().user?.id ?? null;

  return useMemo(() => {
    if (showId === undefined)
      return { restart: () => () => undefined, hasPendingMarks: () => false };
    const queryKey = showProgressKey(userId, showId);
    const put = (progress: ShowProgress) => {
      void queryClient.cancelQueries({ queryKey }, { revert: false });
      queryClient.setQueryData(queryKey, progress);
    };
    return {
      restart: (rewatch) => {
        const known = queryClient.getQueryData<ShowProgress>(queryKey);
        if (!known) return () => undefined;
        put(restartedProgress(known, rewatch));
        return () => put(known);
      },
      hasPendingMarks: () => queryClient.isMutating({ mutationKey: watchMutationKey(showId) }) > 0,
    };
  }, [queryClient, showId, userId]);
}

interface WatchedShow {
  showId: string;
  seasons?: readonly Season[];
  onSynced?: () => void;
  onFailed?: () => void;
}

type SetWatched = (change: WatchChange, onSaved?: () => void) => void;

const NO_SEASONS: readonly Season[] = [];

export function useSetEpisodesWatched({
  showId,
  seasons = NO_SEASONS,
  onSynced,
  onFailed,
}: WatchedShow): SetWatched {
  const queryClient = useQueryClient();
  const userId = useAuth().user?.id ?? null;
  const queryKey = showProgressKey(userId, showId);
  const mutationKey = watchMutationKey(showId);

  const { mutateAsync } = useMutation({
    mutationKey,
    scope: showWatchScope(showId),
    mutationFn: sendWatchChange,
    onMutate: async (change) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<ShowProgress>(
        queryKey,
        (current) => current && applyWatchChange(current, change, seasons),
      );
    },
    onError: (error, change) => {
      console.error('Saving episode progress failed', { showId, change, error });
      onFailed?.();
    },
    onSettled: async () => {
      if (queryClient.isMutating({ mutationKey }) > 1) return;
      onSynced?.();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: EPISODE_PROGRESS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: UP_NEXT_QUERY_KEY }),
      ]);
    },
  });

  return (change, onSaved) => {
    if (change.episodeIds.length === 0) return;
    mutateAsync(change).then(onSaved, () => undefined);
  };
}
