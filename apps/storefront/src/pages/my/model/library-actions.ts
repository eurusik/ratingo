'use client';

import { useCallback, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { useRefreshWatchProgress } from '@/entities/episode';
import {
  useLibraryListsStore,
  useLibraryStore,
  useMediaStateStore,
  type LibraryList,
} from '@/entities/library';
import { SUBSCRIPTIONS_KEY } from '@/entities/subscription';
import { useRemoveFromLibrary } from '@/features/remove-from-library';
import { useTranslation } from '@/shared/i18n';
import { showUndoToast, track } from '@/shared/lib';
import { moveSpecs, type MoveSpec, type MoveSpecs } from './library-move-specs';
import { useLibraryMoveActions } from './library-moves';
import type { LibraryTitle } from './library-title';

type Act<K extends keyof MoveSpecs> = (...args: Parameters<MoveSpecs[K]>) => void;

interface TrackedMove {
  rowId: string;
  token: number;
}

export type LibraryActions = { [K in keyof MoveSpecs]: Act<K> } & {
  refresh: () => Promise<void>;
  removeFromLibrary: (title: LibraryTitle, from: LibraryList) => void;
};

export function useLibraryActions(): LibraryActions {
  const { dict } = useTranslation();
  const queryClient = useQueryClient();
  const lists = useLibraryListsStore();
  const saveStatuses = useLibraryStore();
  const mediaStates = useMediaStateStore();
  const moves = useLibraryMoveActions();
  const refreshWatchProgress = useRefreshWatchProgress();
  const remove = useRemoveFromLibrary();

  const refresh = useCallback(async () => {
    await Promise.all([lists.refresh(), refreshWatchProgress()]);
  }, [lists, refreshWatchProgress]);

  const settle = useCallback(
    async (spec: MoveSpec, change: () => Promise<unknown>, move?: TrackedMove) => {
      const { mediaItemId } = spec.title;
      let isSaved = true;
      try {
        await change();
      } catch (error) {
        isSaved = false;
        console.error('Updating the library failed', { mediaItemId, error });
        toast.danger(dict.my.toast.failed);
      }
      mediaStates.refresh(mediaItemId);
      saveStatuses.refresh(mediaItemId);
      void queryClient.invalidateQueries({ queryKey: SUBSCRIPTIONS_KEY });
      await refresh().catch((error: unknown) => {
        console.error('Refreshing the library failed', { mediaItemId, error });
      });
      if (move) moves.forget(move.rowId, move.token);
      return isSaved;
    },
    [dict, mediaStates, moves, queryClient, refresh, saveStatuses],
  );

  const trackRow = useCallback(
    (rowId: string | undefined, to: LibraryList | undefined): TrackedMove | undefined =>
      rowId === undefined ? undefined : { rowId, token: moves.track(rowId, to ?? 'gone') },
    [moves],
  );

  const run = useCallback(
    (action: keyof MoveSpecs, spec: MoveSpec) => {
      const { title, viewingId, from, to } = spec;
      const isMove = from !== to;
      const rowId = viewingId ?? (isMove ? title.mediaItemId : undefined);
      if (isMove) lists.move({ from, to });
      const committed = settle(spec, spec.commit, trackRow(rowId, to));
      void committed.then((isCommitted) => {
        if (isCommitted) track('library_action', { action });
      });
      showUndoToast({
        key: title.mediaItemId,
        message: spec.message,
        description: spec.description,
        undoLabel: dict.my.toast.undo,
        onUndo: () => {
          void committed.then((isCommitted) => {
            if (!isCommitted) return;
            if (isMove) lists.move({ from: to, to: from });
            return settle(spec, spec.revert, trackRow(rowId, from));
          });
        },
      });
    },
    [dict, lists, settle, trackRow],
  );

  const removeFromLibrary = useCallback(
    (title: LibraryTitle, from: LibraryList) => {
      const { mediaItemId } = title;
      const token = moves.track(mediaItemId, 'gone');
      lists.move({ from });
      remove(title, {
        onUndo: () => {
          lists.move({ to: from });
          moves.forget(mediaItemId, token);
        },
        onSettled: () => moves.forget(mediaItemId, token),
      });
    },
    [lists, moves, remove],
  );

  return useMemo(() => {
    const specs = moveSpecs(dict);
    return {
      refresh,
      removeFromLibrary,
      pause: (...args) => run('pause', specs.pause(...args)),
      drop: (...args) => run('drop', specs.drop(...args)),
      dropPaused: (...args) => run('dropPaused', specs.dropPaused(...args)),
      restore: (...args) => run('restore', specs.restore(...args)),
      start: (...args) => run('start', specs.start(...args)),
      startOver: (...args) => run('startOver', specs.startOver(...args)),
      stopRewatch: (...args) => run('stopRewatch', specs.stopRewatch(...args)),
      markMovieWatched: (...args) => run('markMovieWatched', specs.markMovieWatched(...args)),
      watchMovieAgain: (...args) => run('watchMovieAgain', specs.watchMovieAgain(...args)),
      removeViewing: (...args) => run('removeViewing', specs.removeViewing(...args)),
      removeFromPlan: (...args) => run('removeFromPlan', specs.removeFromPlan(...args)),
      rate: (...args) => run('rate', specs.rate(...args)),
    } satisfies LibraryActions;
  }, [dict, refresh, removeFromLibrary, run]);
}
