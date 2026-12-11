'use client';

import { useCallback } from 'react';
import { toast } from '@heroui/react';
import { useLibraryListsStore, useMediaStateStore } from '@/entities/library';
import { libraryApi } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { showUndoToast, track } from '@/shared/lib';

export interface RatedShow {
  mediaItemId: string;
  title: string;
}

export function useRateShow(): (show: RatedShow, rating: number) => Promise<boolean> {
  const { dict } = useTranslation();
  const mediaStates = useMediaStateStore();
  const lists = useLibraryListsStore();
  const copy = dict.home.upNext;

  const save = useCallback(
    async (show: RatedShow, rating: number | null) => {
      try {
        mediaStates.write(
          show.mediaItemId,
          await libraryApi.setRating(show.mediaItemId, rating, 'show'),
        );
        void lists.refresh();
        track('rate_title', { rating, media_type: 'show' });
        return true;
      } catch (error) {
        console.error('Saving a rating failed', { mediaItemId: show.mediaItemId, error });
        mediaStates.refresh(show.mediaItemId);
        toast.danger(copy.rateFailed);
        return false;
      }
    },
    [copy, lists, mediaStates],
  );

  return useCallback(
    async (show, rating) => {
      const isSaved = await save(show, rating);
      if (!isSaved) return false;
      showUndoToast({
        key: `rating:${show.mediaItemId}`,
        message: interpolate(copy.rated, { title: show.title }),
        undoLabel: copy.undo,
        onUndo: () => void save(show, null),
      });
      return true;
    },
    [copy, save],
  );
}
