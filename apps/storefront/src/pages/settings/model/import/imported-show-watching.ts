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
  const [openShow, setOpenShow] = useState<RatedShow>();
  const inFlight = useRef(new Set<string>());

  const moveTo = async (
    mediaItemId: string,
    state: WatchState,
    failedText = dict.settings.import.shows.failed,
  ) => {
    if (inFlight.current.has(mediaItemId)) return false;
    inFlight.current.add(mediaItemId);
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
      inFlight.current.delete(mediaItemId);
    }
  };

  const markWatching = async (show: RatedShow, mark: WatchMark): Promise<boolean> => {
    setOpenShow(undefined);
    if (mark.kind === 'caughtUp') return true;
    return moveTo(show.mediaItemId, 'watching');
  };

  const markPlanned = (show: RatedShow) =>
    moveTo(show.mediaItemId, 'planned', dict.settings.import.review.show.failed);

  return {
    openShow,
    open: setOpenShow,
    close: () => setOpenShow(undefined),
    markWatching,
    markPlanned,
  };
}
