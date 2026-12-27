'use client';

import { useCallback, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { CALENDAR_QUERY_KEY } from '@/entities/episode';
import {
  NOT_SAVED,
  isSaved,
  useLibraryListsStore,
  useLibraryStore,
  useMediaStateStore,
  useWriteViewings,
} from '@/entities/library';
import { SUBSCRIPTIONS_KEY } from '@/entities/subscription';
import { libraryApi, type MediaSaveStatus, type Viewing } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { closeUndoToast, randomUuid, showUndoToast, track } from '@/shared/lib';
import {
  SAVED_LISTS_MUTATION_KEY,
  applyPlan,
  changedForLater,
  fetchSaveStatus,
  titleOrderOf,
  useIsLatestChange,
  type SavableMedia,
  type SavedListsChange,
} from './saved-lists';

type ViewingIntent = { kind: 'add' } | { kind: 'undo'; previous: Promise<MediaSaveStatus> };

interface ViewingChange {
  media: SavableMedia;
  viewingId: string;
  intent: ViewingIntent;
  optimistic: MediaSaveStatus;
}

interface AppliedViewingChange extends SavedListsChange {
  viewings: Viewing[];
}

async function applyViewingChange({
  media: { mediaItemId },
  viewingId,
  intent,
}: ViewingChange): Promise<AppliedViewingChange> {
  if (intent.kind === 'add') {
    const before = await fetchSaveStatus(mediaItemId);
    const viewings = await libraryApi.addViewing(mediaItemId, viewingId);
    return { before, after: NOT_SAVED, viewings };
  }
  const viewings = await libraryApi.removeViewing(mediaItemId, viewingId);
  const before = await fetchSaveStatus(mediaItemId);
  const after = await applyPlan(mediaItemId, before, await intent.previous);
  return { before, after, viewings };
}

export type WatchAgain = (media: SavableMedia, rateAction: ReactNode) => void;

export function useWatchAgain(): WatchAgain {
  const { dict } = useTranslation();
  const queryClient = useQueryClient();
  const store = useLibraryStore();
  const mediaStates = useMediaStateStore();
  const lists = useLibraryListsStore();
  const writeViewings = useWriteViewings();
  const isLatestChange = useIsLatestChange();
  const { watchedAgain, undo, viewingFailed } = dict.saveToLibrary.toast;

  const { mutateAsync } = useMutation({
    mutationKey: SAVED_LISTS_MUTATION_KEY,
    mutationFn: (change: ViewingChange) =>
      titleOrderOf(queryClient)(change.media.mediaItemId, () => applyViewingChange(change)),
    onMutate: ({ media, optimistic }) => store.write(media.mediaItemId, optimistic),
    onSuccess: ({ before, after, viewings }, { media, intent }) => {
      if (intent.kind === 'add') track('library_action', { action: 'watch_again' });
      if (isLatestChange(media.mediaItemId)) store.write(media.mediaItemId, after);
      writeViewings(media.mediaItemId, viewings);
      if (changedForLater({ before, after })) {
        void queryClient.invalidateQueries({ queryKey: SUBSCRIPTIONS_KEY });
        void queryClient.invalidateQueries({ queryKey: CALENDAR_QUERY_KEY });
      }
    },
    onError: (error, { media }) => {
      console.error('Updating the viewings failed', { mediaItemId: media.mediaItemId, error });
      closeUndoToast(media.mediaItemId);
      if (isLatestChange(media.mediaItemId)) store.refresh(media.mediaItemId);
      toast.danger(viewingFailed);
    },
    onSettled: (_applied, _error, { media }) => {
      mediaStates.refresh(media.mediaItemId);
      void lists.refresh();
    },
  });

  return useCallback(
    (media, rateAction) => {
      const viewingId = randomUuid();
      const shown = store.read(media.mediaItemId);
      const change = (intent: ViewingIntent, optimistic: MediaSaveStatus) =>
        mutateAsync({ media, viewingId, intent, optimistic }).catch(() => null);
      const added = change({ kind: 'add' }, NOT_SAVED);
      if (isSaved(shown)) lists.move({ from: 'plan' });

      showUndoToast({
        key: media.mediaItemId,
        message: interpolate(watchedAgain, { title: media.title }),
        description: rateAction,
        undoLabel: undo,
        onUndo: () => {
          const previous = added.then((applied) => applied?.before ?? shown);
          void change({ kind: 'undo', previous }, shown);
        },
      });
    },
    [lists, mutateAsync, store, undo, watchedAgain],
  );
}
