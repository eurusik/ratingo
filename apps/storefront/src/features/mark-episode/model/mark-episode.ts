'use client';

import { useCallback, type ReactNode } from 'react';
import { useMutation, useIsMutating, useQueryClient, type Mutation } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { setEpisodeWatched, useRefreshWatchProgress } from '@/entities/episode';
import { useLibraryListsStore, useLibraryStore, useMediaStateStore } from '@/entities/library';
import { SUBSCRIPTIONS_KEY } from '@/entities/subscription';
import { interpolate, useTranslation, type Dictionary } from '@/shared/i18n';
import { closeUndoToast, showUndoToast, track } from '@/shared/lib';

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
  markedToast?: (mark: EpisodeMark) => MarkedToast;
  retryOnFailure?: boolean;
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

function showFailureToast(copy: Dictionary['markEpisode'], retry?: () => void): void {
  const toastId = toast.danger(copy.failed, {
    actionProps: retry && {
      children: copy.retry,
      variant: 'tertiary',
      size: 'sm',
      onPress: () => {
        toast.close(toastId);
        retry();
      },
    },
  });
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

      const markFailed = () => {
        closeUndoToast(mark.show.mediaItemId);
        showFailureToast(copy, retryOnFailure ? () => markEpisode(mark) : undefined);
      };
      const unmarkFailed = () => showFailureToast(copy);

      const committed = saveWatchChange({ mark, watched: true, onFailed: markFailed }).then(
        () => {
          track('library_action', { action: 'markEpisodeWatched' });
          return true;
        },
        () => false,
      );

      const { message, description } = markedToast?.(mark) ?? {
        message: interpolate(copy.watched, { title: mark.show.title, code: mark.code }),
      };
      showUndoToast({
        key: mark.show.mediaItemId,
        message,
        description,
        undoLabel: copy.undo,
        onUndo: () => {
          void committed.then((isCommitted) => {
            if (!isCommitted) return;
            return saveWatchChange({ mark, watched: false, onFailed: unmarkFailed }).catch(
              () => undefined,
            );
          });
        },
      });
    },
    [copy, markedToast, queryClient, retryOnFailure, saveWatchChange],
  );
}

export function useIsMarkingEpisode(episodeId: string): boolean {
  return useIsMutating(pendingMarkOf(episodeId)) > 0;
}
