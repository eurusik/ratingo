'use client';

import { useMutation } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { LIBRARY_QUERY_KEY, useLibraryListsStore, useWriteViewings } from '@/entities/library';
import { libraryApi, type Viewing } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { closeUndoToast, showUndoToast, track } from '@/shared/lib';

type ViewingChange =
  | { kind: 'date'; viewing: Viewing; watchedAt: string }
  | { kind: 'remove'; viewing: Viewing }
  | { kind: 'restore'; viewing: Viewing };

function applyChange(mediaItemId: string, change: ViewingChange): Promise<Viewing[]> {
  const { id, watchedAt, dateKnown } = change.viewing;
  if (change.kind === 'date') {
    return libraryApi.changeViewingDate(mediaItemId, id, change.watchedAt);
  }
  if (change.kind === 'remove') return libraryApi.removeViewing(mediaItemId, id);
  return libraryApi.addViewing(mediaItemId, id, { watchedAt, dateKnown });
}

export interface ViewingChanges {
  pending: ViewingChange | undefined;
  changeDate: (viewing: Viewing, watchedAt: string) => void;
  remove: (viewing: Viewing) => void;
}

export function useViewingChanges(mediaItemId: string): ViewingChanges {
  const { dict } = useTranslation();
  const writeViewings = useWriteViewings();
  const lists = useLibraryListsStore();
  const { removed, undo, failed } = dict.details.viewings;

  const { mutate, isPending, variables } = useMutation({
    mutationKey: [...LIBRARY_QUERY_KEY, 'viewings', mediaItemId],
    scope: { id: `viewings:${mediaItemId}` },
    mutationFn: (change: ViewingChange) => applyChange(mediaItemId, change),
    onSuccess: (viewings, { kind, viewing }) => {
      writeViewings(mediaItemId, viewings);
      track('library_action', { action: `viewing_${kind}` });
      if (kind === 'remove') offerUndo(viewing);
    },
    onError: (error) => {
      console.error('Changing a viewing failed', { mediaItemId, error });
      toast.danger(failed);
    },
    onSettled: () => void lists.refresh(),
  });

  function offerUndo(viewing: Viewing) {
    showUndoToast({
      key: `viewing:${viewing.id}`,
      message: removed,
      undoLabel: undo,
      onUndo: () => mutate({ kind: 'restore', viewing }),
    });
  }

  return {
    pending: isPending ? variables : undefined,
    changeDate: (viewing, watchedAt) => mutate({ kind: 'date', viewing, watchedAt }),
    remove: (viewing) => {
      closeUndoToast(mediaItemId);
      mutate({ kind: 'remove', viewing });
    },
  };
}
