'use client';

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { libraryApi, type MediaType, type UserMediaState, type ViewerMark } from '@/shared/api';
import { createBatchLoader, scoreFromPercent } from '@/shared/lib';
import { MAX_IDS_PER_REQUEST, viewerMarkKey } from './library-keys';

const NO_MARK: ViewerMark = { rating: null, isCompleted: false };

const markLoader = createBatchLoader((ids) => libraryApi.getViewerMarks(ids), MAX_IDS_PER_REQUEST);

export function viewerMarkOf(
  mediaState: Pick<UserMediaState, 'rating' | 'state'> | null,
): ViewerMark {
  if (!mediaState) return NO_MARK;
  return { rating: mediaState.rating ?? null, isCompleted: mediaState.state === 'completed' };
}

export function isMovieWatched({ rating, isCompleted }: ViewerMark): boolean {
  return isCompleted || rating !== null;
}

function useViewerMark(mediaItemId: string, isNeeded = true): ViewerMark {
  const { isAuthenticated } = useAuth();
  const { data } = useQuery({
    queryKey: viewerMarkKey(mediaItemId),
    queryFn: async () => (await markLoader.load(mediaItemId)) ?? NO_MARK,
    enabled: isAuthenticated && isNeeded,
  });
  return isAuthenticated ? (data ?? NO_MARK) : NO_MARK;
}

export function useOwnScore(mediaItemId: string): number | undefined {
  return scoreFromPercent(useViewerMark(mediaItemId).rating);
}

export function useIsWatchedMovie(media: { mediaItemId: string; type: MediaType }): boolean {
  const isMovie = media.type === 'movie';
  return isMovieWatched(useViewerMark(media.mediaItemId, isMovie)) && isMovie;
}
