'use client';

import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { useRefreshWatchProgress } from '@/entities/episode';
import { useLibraryListsStore, useLibraryStore, useMediaStateStore } from '@/entities/library';
import { SUBSCRIPTIONS_KEY } from '@/entities/subscription';
import { libraryApi, type MediaType } from '@/shared/api';
import { interpolate, useTranslation, type Dictionary } from '@/shared/i18n';
import { closeUndoToast, showUndoToast, track } from '@/shared/lib';

export type Shelf = 'paused' | 'dropped';

export interface ShelvableShow {
  mediaItemId: string;
  title: string;
  type: MediaType;
}

interface ShelveOptions {
  onUndo?: () => void;
  onFailed?: () => void;
}

export const putOnShelf: Record<Shelf, (show: ShelvableShow) => Promise<unknown>> = {
  paused: (show) => libraryApi.pause(show.mediaItemId),
  dropped: (show) => libraryApi.setState(show.mediaItemId, 'dropped', show.type),
};

export const takeOffShelf: Record<Shelf, (show: ShelvableShow) => Promise<unknown>> = {
  paused: (show) => libraryApi.resume(show.mediaItemId),
  dropped: (show) => libraryApi.setState(show.mediaItemId, 'watching', show.type),
};

const TRACKED_ACTION: Record<Shelf, string> = { paused: 'pause', dropped: 'drop' };

export function shelvedMessage(shelf: Shelf, show: ShelvableShow, dict: Dictionary): string {
  return interpolate(dict.shelveShow[shelf], { title: show.title });
}

function useSettleShelfChange(): (mediaItemId: string) => Promise<void> {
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

export function useShelveShow() {
  const { dict } = useTranslation();
  const settle = useSettleShelfChange();

  const save = useCallback(
    async (change: () => Promise<unknown>, show: ShelvableShow, shelf: Shelf) => {
      try {
        await change();
        return true;
      } catch (error) {
        console.error('Moving the show to a shelf failed', {
          mediaItemId: show.mediaItemId,
          shelf,
          error,
        });
        toast.danger(dict.shelveShow.failed);
        return false;
      } finally {
        await settle(show.mediaItemId);
      }
    },
    [dict, settle],
  );

  return useCallback(
    (show: ShelvableShow, shelf: Shelf, { onUndo, onFailed }: ShelveOptions = {}) => {
      const committed = save(() => putOnShelf[shelf](show), show, shelf).then((isSaved) => {
        if (isSaved) track('library_action', { action: TRACKED_ACTION[shelf] });
        else {
          closeUndoToast(show.mediaItemId);
          onFailed?.();
        }
        return isSaved;
      });
      showUndoToast({
        key: show.mediaItemId,
        message: shelvedMessage(shelf, show, dict),
        undoLabel: dict.shelveShow.undo,
        onUndo: () => {
          void committed.then((isCommitted) => {
            if (!isCommitted) return;
            onUndo?.();
            return save(() => takeOffShelf[shelf](show), show, shelf);
          });
        },
      });
    },
    [dict, save],
  );
}
