'use client';

import { useMemo } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import {
  setEpisodeWatched,
  showWatchScope,
  useRefreshWatchProgress,
  useShowRestart,
} from '@/entities/episode';
import {
  NOT_SAVED,
  isSaved,
  useLibraryListsStore,
  useLibraryStore,
  useMediaStateStore,
  useNextViewingNumber,
} from '@/entities/library';
import { SUBSCRIPTIONS_KEY } from '@/entities/subscription';
import { libraryApi, type ActiveRewatch } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { closeUndoToast, randomUuid, showUndoToast, track } from '@/shared/lib';
import {
  SAVED_LISTS_MUTATION_KEY,
  applyPlan,
  fetchSaveStatus,
  titleOrderOf,
  useIsLatestChange,
  type SavableMedia,
} from './saved-lists';

interface RewatchChange {
  media: SavableMedia;
  send: () => Promise<unknown>;
  failureMessage: string;
  onFailed?: () => void;
}

interface StopOptions {
  onUndo?: () => void;
  onFailed?: () => void;
}

export interface RewatchEpisode {
  episodeId: string;
  code: string;
}

export interface RewatchShow {
  start: (media: SavableMedia) => void;
  stop: (media: SavableMedia, rewatch: ActiveRewatch, options?: StopOptions) => void;
  markWatched: (media: SavableMedia, episode: RewatchEpisode) => void;
}

function useChangeRewatch(showId: string | undefined, hasPendingMarks: () => boolean) {
  const queryClient = useQueryClient();
  const saveStatuses = useLibraryStore();
  const mediaStates = useMediaStateStore();
  const lists = useLibraryListsStore();
  const refreshWatchProgress = useRefreshWatchProgress();
  const isLatestChange = useIsLatestChange();

  const { mutateAsync } = useMutation({
    mutationKey: SAVED_LISTS_MUTATION_KEY,
    scope: showId === undefined ? undefined : showWatchScope(showId),
    mutationFn: ({ media, send }: RewatchChange) =>
      titleOrderOf(queryClient)(media.mediaItemId, send),
    onError: (error, { media, failureMessage, onFailed }) => {
      console.error('Updating the rewatch failed', { mediaItemId: media.mediaItemId, error });
      closeUndoToast(media.mediaItemId);
      onFailed?.();
      toast.danger(failureMessage);
    },
    onSettled: (_data, _error, { media }) => {
      if (!isLatestChange(media.mediaItemId)) return;
      mediaStates.refresh(media.mediaItemId);
      saveStatuses.refresh(media.mediaItemId);
      void lists.refresh();
      void queryClient.invalidateQueries({ queryKey: SUBSCRIPTIONS_KEY });
      if (!hasPendingMarks()) void refreshWatchProgress();
    },
  });

  return useMemo(
    () => (change: RewatchChange) =>
      mutateAsync(change).then(
        () => true,
        () => false,
      ),
    [mutateAsync],
  );
}

export function useRewatchShow(showId?: string): RewatchShow {
  const { dict } = useTranslation();
  const saveStatuses = useLibraryStore();
  const mediaStates = useMediaStateStore();
  const lists = useLibraryListsStore();
  const nextViewingNumber = useNextViewingNumber();
  const { restart, hasPendingMarks } = useShowRestart(showId);
  const change = useChangeRewatch(showId, hasPendingMarks);

  return useMemo(() => {
    const { startedOver, rewatchStopped, rewatchFailed, undo } = dict.saveToLibrary.toast;

    const start = (media: SavableMedia) => {
      const { mediaItemId, title } = media;
      const rewatch = { viewingId: randomUuid(), number: nextViewingNumber(mediaItemId) };
      const shown = saveStatuses.read(mediaItemId);
      let savedBefore = shown;
      const revertState = mediaStates.patch(mediaItemId, { state: 'watching', rewatch });
      const revertProgress = restart(rewatch);
      const revert = () => {
        saveStatuses.write(mediaItemId, shown);
        revertState();
        revertProgress();
      };
      saveStatuses.write(mediaItemId, NOT_SAVED);
      if (isSaved(shown)) lists.move({ from: 'plan' });

      const started = change({
        media,
        failureMessage: rewatchFailed,
        onFailed: revert,
        send: async () => {
          savedBefore = await fetchSaveStatus(mediaItemId);
          await libraryApi.startRewatch(mediaItemId, rewatch.viewingId);
        },
      });
      void started.then((isStarted) => {
        if (isStarted) track('library_action', { action: 'start_rewatch' });
      });

      showUndoToast({
        key: mediaItemId,
        message: interpolate(startedOver, { title }),
        undoLabel: undo,
        onUndo: () => {
          revert();
          void change({
            media,
            failureMessage: rewatchFailed,
            send: async () => {
              if (!(await started)) return;
              await libraryApi.cancelRewatch(mediaItemId, rewatch.viewingId);
              await applyPlan(mediaItemId, await fetchSaveStatus(mediaItemId), savedBefore);
            },
          });
        },
      });
    };

    const stop: RewatchShow['stop'] = (media, { viewingId }, { onUndo, onFailed } = {}) => {
      const { mediaItemId, title } = media;
      const stopped = change({
        media,
        failureMessage: rewatchFailed,
        onFailed,
        send: () => libraryApi.stopRewatch(mediaItemId, viewingId),
      });
      void stopped.then((isStopped) => {
        if (isStopped) track('library_action', { action: 'stop_rewatch' });
      });

      showUndoToast({
        key: mediaItemId,
        message: interpolate(rewatchStopped, { title }),
        undoLabel: undo,
        onUndo: () => {
          void stopped.then((isStopped) => {
            if (!isStopped) return;
            onUndo?.();
            return change({
              media,
              failureMessage: rewatchFailed,
              send: () => libraryApi.startRewatch(mediaItemId, viewingId),
            });
          });
        },
      });
    };

    const markWatched: RewatchShow['markWatched'] = (media, { episodeId, code }) => {
      const { watched, markFailed, unmarkFailed, undo: undoMark } = dict.markEpisode;
      const episode = { title: media.title, code };
      const marked = change({
        media,
        failureMessage: interpolate(markFailed, episode),
        send: () => setEpisodeWatched(episodeId, true),
      });
      void marked.then((isMarked) => {
        if (isMarked) track('library_action', { action: 'markEpisodeWatched' });
      });

      showUndoToast({
        key: media.mediaItemId,
        message: interpolate(watched, episode),
        undoLabel: undoMark,
        onUndo: () => {
          void marked.then((isMarked) => {
            if (!isMarked) return;
            return change({
              media,
              failureMessage: interpolate(unmarkFailed, episode),
              send: () => setEpisodeWatched(episodeId, false),
            });
          });
        },
      });
    };

    return { start, stop, markWatched };
  }, [change, dict, lists, mediaStates, nextViewingNumber, restart, saveStatuses]);
}
