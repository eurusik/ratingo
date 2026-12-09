'use client';

import { useCallback } from 'react';
import { useMutation, useQueryClient, type Mutation } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { isNoResponseError } from '@ratingo/web-core/api';
import { CALENDAR_QUERY_KEY } from '@/entities/episode';
import {
  LIBRARY_QUERY_KEY,
  NOT_SAVED,
  isSaved,
  useLibraryListsStore,
  useLibraryStore,
} from '@/entities/library';
import { SUBSCRIPTIONS_KEY } from '@/entities/subscription';
import { libraryApi, type MediaSaveStatus, type SaveList } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { closeUndoToast, showUndoToast, track, type HomeBlock } from '@/shared/lib';
import { ensureSaved, planListChanges } from './save-plan';

export interface SavableMedia {
  mediaItemId: string;
  title: string;
  origin?: HomeBlock;
}

type SaveIntent =
  { kind: 'save' } | { kind: 'remove' } | { kind: 'restore'; previous: Promise<MediaSaveStatus> };

interface StatusChange {
  media: SavableMedia;
  intent: SaveIntent;
  optimistic: MediaSaveStatus;
}

interface AppliedChange {
  before: MediaSaveStatus;
  after: MediaSaveStatus;
}

const SAVE_MUTATION_KEY = [...LIBRARY_QUERY_KEY, 'save'] as const;

function activeList(status: MediaSaveStatus): SaveList {
  return status.isConsidering && !status.isForLater ? 'considering' : 'for_later';
}

async function targetFor(intent: SaveIntent, before: MediaSaveStatus): Promise<MediaSaveStatus> {
  if (intent.kind === 'save') return ensureSaved(before);
  if (intent.kind === 'remove') return NOT_SAVED;
  return intent.previous;
}

async function currentStatus(mediaItemId: string): Promise<MediaSaveStatus> {
  const statuses = await libraryApi.getSaveStatuses([mediaItemId]);
  return statuses[mediaItemId] ?? NOT_SAVED;
}

async function applyPlan(
  mediaItemId: string,
  before: MediaSaveStatus,
  target: MediaSaveStatus,
): Promise<MediaSaveStatus> {
  let after = before;
  for (const { list, action } of planListChanges(before, target)) {
    after =
      action === 'save'
        ? await libraryApi.save(mediaItemId, list)
        : await libraryApi.unsave(mediaItemId, list);
  }
  return after;
}

async function confirmedByServer(
  mediaItemId: string,
  target: MediaSaveStatus,
): Promise<MediaSaveStatus | null> {
  const status = await currentStatus(mediaItemId).catch(() => null);
  if (status === null) return null;
  return planListChanges(status, target).length === 0 ? status : null;
}

async function applyChange({ media, intent }: StatusChange): Promise<AppliedChange> {
  const before = await currentStatus(media.mediaItemId);
  const target = await targetFor(intent, before);
  try {
    return { before, after: await applyPlan(media.mediaItemId, before, target) };
  } catch (error) {
    if (!isNoResponseError(error)) throw error;
    const after = await confirmedByServer(media.mediaItemId, target);
    if (after === null) throw error;
    return { before, after };
  }
}

function changedForLater({ before, after }: AppliedChange): boolean {
  return after.isForLater !== before.isForLater;
}

function changesMedia(mediaItemId: string) {
  return (mutation: Mutation<unknown, unknown, unknown>) =>
    (mutation.state.variables as StatusChange | undefined)?.media.mediaItemId === mediaItemId;
}

export function useLibrarySave() {
  const { dict } = useTranslation();
  const queryClient = useQueryClient();
  const store = useLibraryStore();
  const lists = useLibraryListsStore();

  const isLatestChange = useCallback(
    (mediaItemId: string) =>
      queryClient.isMutating({
        mutationKey: SAVE_MUTATION_KEY,
        predicate: changesMedia(mediaItemId),
      }) <= 1,
    [queryClient],
  );

  const { mutateAsync } = useMutation({
    mutationKey: SAVE_MUTATION_KEY,
    scope: { id: 'save-to-library' },
    mutationFn: applyChange,
    onMutate: ({ media, optimistic }) => store.write(media.mediaItemId, optimistic),
    onSuccess: ({ before, after }, { media, intent }) => {
      track('save_to_library', {
        action: intent.kind,
        list: activeList(isSaved(after) ? after : before),
        origin: media.origin,
      });
      if (isLatestChange(media.mediaItemId)) store.write(media.mediaItemId, after);
      void lists.refresh();
      if (changedForLater({ before, after })) {
        void queryClient.invalidateQueries({ queryKey: SUBSCRIPTIONS_KEY });
        void queryClient.invalidateQueries({ queryKey: CALENDAR_QUERY_KEY });
      }
    },
    onError: (error, { media }) => {
      console.error('Updating the library failed', { mediaItemId: media.mediaItemId, error });
      closeUndoToast(media.mediaItemId);
      if (isLatestChange(media.mediaItemId)) store.refresh(media.mediaItemId);
      toast.danger(dict.saveToLibrary.toast.failed);
    },
  });

  const change = useCallback(
    (media: SavableMedia, intent: SaveIntent, optimistic: MediaSaveStatus) =>
      mutateAsync({ media, intent, optimistic }).catch(() => null),
    [mutateAsync],
  );

  const changeWithUndo = useCallback(
    (media: SavableMedia, intent: SaveIntent, toastMessage?: string) => {
      const shown = store.read(media.mediaItemId);
      const optimistic = intent.kind === 'remove' ? NOT_SAVED : ensureSaved(shown);
      const applied = change(media, intent, optimistic);
      const message = isSaved(optimistic)
        ? dict.saveToLibrary.toast.saved
        : dict.saveToLibrary.toast.removed;

      showUndoToast({
        key: media.mediaItemId,
        message: toastMessage ?? interpolate(message, { title: media.title }),
        undoLabel: dict.saveToLibrary.toast.undo,
        onUndo: () => {
          const previous = applied.then((result) => result?.before ?? shown);
          void change(media, { kind: 'restore', previous }, shown);
        },
      });
    },
    [change, dict, store],
  );

  const toggleSaved = useCallback(
    (media: SavableMedia) =>
      changeWithUndo(media, {
        kind: isSaved(store.read(media.mediaItemId)) ? 'remove' : 'save',
      }),
    [changeWithUndo, store],
  );
  const save = useCallback(
    (media: SavableMedia) => changeWithUndo(media, { kind: 'save' }),
    [changeWithUndo],
  );

  const removeIfSaved = useCallback(
    (media: SavableMedia, toastMessage: string) => {
      if (isSaved(store.read(media.mediaItemId))) {
        changeWithUndo(media, { kind: 'remove' }, toastMessage);
      }
    },
    [changeWithUndo, store],
  );

  return { toggleSaved, save, removeIfSaved };
}
