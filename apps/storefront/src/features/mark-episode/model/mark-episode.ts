'use client';

import { useCallback, type ReactNode } from 'react';
import { useMutation, useIsMutating, useQueryClient, type Mutation } from '@tanstack/react-query';
import { setEpisodeWatched, useRefreshWatchProgress } from '@/entities/episode';
import { useLibraryListsStore, useLibraryStore, useMediaStateStore } from '@/entities/library';
import { SUBSCRIPTIONS_KEY } from '@/entities/subscription';
import { interpolate, useTranslation } from '@/shared/i18n';
import { closeUndoToast, showUndoToast, track } from '@/shared/lib';
import { closeFailureToast, showFailureToast } from './failure-toast';

export interface EpisodeMark {
  show: { mediaItemId: string; title: string };
  episodeId: string;
  code: string;
}

export interface MarkedToast {
  message: string;
  description?: ReactNode;
}

export interface MarkEpisodeOptions {
  markedToast?: (mark: EpisodeMark) => MarkedToast | undefined;
  retryOnFailure?: boolean;
  onUndo?: (mark: EpisodeMark) => void;
  onRetry?: (mark: EpisodeMark) => void;
  onMarkFailed?: (mark: EpisodeMark) => void;
}

interface WatchChange {
  mark: EpisodeMark;
  watched: boolean;
  onFailed: () => void;
}

type MarkEpisode = (mark: EpisodeMark) => void;

const MARK_EPISODE_KEY = ['mark-episode'] as const;

function pendingMarkOf(episodeId: string) {
  return {
    mutationKey: MARK_EPISODE_KEY,
    status: 'pending',
    predicate: (mutation: Mutation<unknown, Error, unknown>) =>
      (mutation.state.variables as WatchChange | undefined)?.mark.episodeId === episodeId,
  } as const;
}

function useSettleWatchChange(): (mediaItemId: string) => Promise<void> {
  const queryClient = useQueryClient();
  const lists = useLibraryListsStore();
  const saveStatuses = useLibraryStore();
  const mediaStates = useMediaStateStore();
  const refreshWatchProgress = useRefreshWatchProgress();

  return useCallback(
    async (mediaItemId) => {
      mediaStates.refresh(mediaItemId);
      saveStatuses.refresh(mediaItemId);
      void queryClient.invalidateQueries({ queryKey: SUBSCRIPTIONS_KEY });
      await Promise.all([lists.refresh(), refreshWatchProgress()]).catch((error: unknown) => {
        console.error('Refreshing the library failed', { mediaItemId, error });
      });
    },
    [lists, mediaStates, queryClient, refreshWatchProgress, saveStatuses],
  );
}

export function useMarkEpisode({
  markedToast,
  retryOnFailure = true,
  onUndo,
  onRetry,
  onMarkFailed,
}: MarkEpisodeOptions = {}): MarkEpisode {
  const { dict } = useTranslation();
  const queryClient = useQueryClient();
  const settle = useSettleWatchChange();
  const copy = dict.markEpisode;

  const { mutateAsync: saveWatchChange } = useMutation({
    mutationKey: MARK_EPISODE_KEY,
    mutationFn: ({ mark, watched }: WatchChange) => setEpisodeWatched(mark.episodeId, watched),
    onError: (error, { mark, watched, onFailed }) => {
      console.error('Saving the episode mark failed', {
        mediaItemId: mark.show.mediaItemId,
        episodeId: mark.episodeId,
        watched,
        error,
      });
      onFailed();
    },
    onSettled: (_data, _error, { mark }) => settle(mark.show.mediaItemId),
  });

  return useCallback(
    function markEpisode(mark: EpisodeMark) {
      if (queryClient.isMutating(pendingMarkOf(mark.episodeId)) > 0) return;
      closeFailureToast(mark.episodeId);

      const episode = { title: mark.show.title, code: mark.code };
      const retry = {
        label: copy.retry,
        onRetry: () => (onRetry ? onRetry(mark) : markEpisode(mark)),
      };
      const markFailed = () => {
        onMarkFailed?.(mark);
        closeUndoToast(mark.show.mediaItemId);
        showFailureToast(
          mark.episodeId,
          interpolate(copy.markFailed, episode),
          retryOnFailure ? retry : undefined,
        );
      };
      const unmarkFailed = () =>
        showFailureToast(mark.episodeId, interpolate(copy.unmarkFailed, episode));

      const committed = saveWatchChange({ mark, watched: true, onFailed: markFailed }).then(
        () => {
          track('library_action', { action: 'markEpisodeWatched' });
          return true;
        },
        () => false,
      );

      const { message, description } = markedToast?.(mark) ?? {
        message: interpolate(copy.watched, episode),
      };
      showUndoToast({
        key: mark.show.mediaItemId,
        message,
        description,
        undoLabel: copy.undo,
        onUndo: () => {
          onUndo?.(mark);
          void committed.then((isCommitted) => {
            if (!isCommitted) return;
            return saveWatchChange({ mark, watched: false, onFailed: unmarkFailed }).catch(
              () => undefined,
            );
          });
        },
      });
    },
    [
      copy,
      markedToast,
      onMarkFailed,
      onRetry,
      onUndo,
      queryClient,
      retryOnFailure,
      saveWatchChange,
    ],
  );
}

export function useIsMarkingEpisode(episodeId: string): boolean {
  return useIsMutating(pendingMarkOf(episodeId)) > 0;
}
