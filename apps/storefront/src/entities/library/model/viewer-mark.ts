'use client';

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import {
  libraryApi,
  type ActiveRewatch,
  type MediaType,
  type UserMediaState,
  type ViewerMark,
  type WatchState,
} from '@/shared/api';
import { createBatchLoader, scoreFromPercent } from '@/shared/lib';
import { MAX_IDS_PER_REQUEST, viewerMarkKey } from './library-keys';

export type WatchStatus = 'none' | 'watching' | 'watched';

const NO_MARK: ViewerMark = { rating: null, state: null, rewatch: null };

const SHOW_STATUSES: Partial<Record<WatchState, WatchStatus>> = {
  watching: 'watching',
  caught_up: 'watched',
  completed: 'watched',
};

const markLoader = createBatchLoader((ids) => libraryApi.getViewerMarks(ids), MAX_IDS_PER_REQUEST);

export function viewerMarkOf(
  mediaState: Pick<UserMediaState, 'rating' | 'state' | 'rewatch'> | null,
): ViewerMark {
  if (!mediaState) return NO_MARK;
  return {
    rating: mediaState.rating ?? null,
    state: mediaState.state,
    rewatch: mediaState.rewatch ?? null,
  };
}

export function watchStatusOf(
  { rating, state }: Pick<ViewerMark, 'rating' | 'state'>,
  type: MediaType,
): WatchStatus {
  if (type === 'show') return (state && SHOW_STATUSES[state]) ?? 'none';
  return state === 'completed' || rating !== null ? 'watched' : 'none';
}

function useViewerMark(mediaItemId: string): ViewerMark {
  const { isAuthenticated } = useAuth();
  const { data } = useQuery({
    queryKey: viewerMarkKey(mediaItemId),
    queryFn: async () => (await markLoader.load(mediaItemId)) ?? NO_MARK,
    enabled: isAuthenticated,
  });
  return isAuthenticated ? (data ?? NO_MARK) : NO_MARK;
}

export function useOwnScore(mediaItemId: string): number | undefined {
  return scoreFromPercent(useViewerMark(mediaItemId).rating);
}

export function useActiveRewatch(mediaItemId: string): ActiveRewatch | null {
  return useViewerMark(mediaItemId).rewatch;
}

export function useWatchStatus(media: { mediaItemId: string; type: MediaType }): WatchStatus {
  return watchStatusOf(useViewerMark(media.mediaItemId), media.type);
}
