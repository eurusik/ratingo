'use client';

import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { useRefreshWatchProgress } from '@/entities/episode';
import { useLibraryListsStore, useMediaStateStore } from '@/entities/library';
import { SUBSCRIPTIONS_KEY } from '@/entities/subscription';
import { libraryApi, type WatchState } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import type { RatedShow } from './rated-shows';

export type WatchMark =
  { kind: 'stoppedAt'; code: string } | { kind: 'notStarted' } | { kind: 'caughtUp' };

export function useImportedShowWatching() {
  const { dict } = useTranslation();
  const mediaStates = useMediaStateStore();
  const lists = useLibraryListsStore();
  const queryClient = useQueryClient();
  const refreshWatchProgress = useRefreshWatchProgress();
  const [marks, setMarks] = useState<Readonly<Record<string, WatchMark>>>({});
  const [openShow, setOpenShow] = useState<RatedShow>();
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set());
  const inFlight = useRef(new Set<string>());

  const setBusy = (mediaItemId: string, isBusy: boolean) => {
    if (isBusy) inFlight.current.add(mediaItemId);
    else inFlight.current.delete(mediaItemId);
    setBusyIds(new Set(inFlight.current));
  };

  const moveTo = async (
    mediaItemId: string,
    state: WatchState,
    failedText = dict.settings.import.shows.failed,
  ) => {
    if (inFlight.current.has(mediaItemId)) return false;
    setBusy(mediaItemId, true);
    try {
      mediaStates.write(mediaItemId, await libraryApi.setState(mediaItemId, state, 'show'));
      void lists.refresh();
      void refreshWatchProgress();
      void queryClient.invalidateQueries({ queryKey: SUBSCRIPTIONS_KEY });
      return true;
    } catch (error) {
      console.error('Moving an imported show failed', { mediaItemId, state, error });
      toast.danger(failedText);
      return false;
    } finally {
      setBusy(mediaItemId, false);
    }
  };

  const remember = (show: RatedShow, mark: WatchMark) =>
    setMarks((current) => ({ ...current, [show.mediaItemId]: mark }));

  const markWatching = async (show: RatedShow, mark: WatchMark): Promise<boolean> => {
    setOpenShow(undefined);
    if (mark.kind === 'caughtUp') {
      remember(show, mark);
      return true;
    }
    const isMoved = await moveTo(show.mediaItemId, 'watching');
    if (isMoved) remember(show, mark);
    return isMoved;
  };

  const markPlanned = (show: RatedShow) =>
    moveTo(show.mediaItemId, 'planned', dict.settings.import.review.show.failed);

  const unmark = async (show: RatedShow) => {
    if (!(await moveTo(show.mediaItemId, 'completed'))) return;
    setMarks((current) => {
      const { [show.mediaItemId]: _removed, ...rest } = current;
      return rest;
    });
  };

  return {
    marks,
    openShow,
    isBusy: (mediaItemId: string) =>
      busyIds.has(mediaItemId) || openShow?.mediaItemId === mediaItemId,
    open: setOpenShow,
    close: () => setOpenShow(undefined),
    markWatching,
    markPlanned,
    unmark,
  };
}
