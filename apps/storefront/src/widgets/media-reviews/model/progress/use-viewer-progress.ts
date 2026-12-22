'use client';

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { EPISODE_PROGRESS_QUERY_KEY } from '@/entities/episode';
import { useMediaState } from '@/entities/library';
import { usersApi } from '@/shared/api';
import type { ViewerProgress } from './progress';

const VIEWER_PROGRESS_KEY = [...EPISODE_PROGRESS_QUERY_KEY, 'viewer'] as const;

export function useViewerProgress(mediaItemId: string, isNeeded: boolean): ViewerProgress {
  const { user, isLoading } = useAuth();
  const watchState = useMediaState(mediaItemId).mediaState?.state ?? null;
  const viewerId = user?.id ?? null;
  const viewerKey = [...VIEWER_PROGRESS_KEY, viewerId];
  const { data } = useQuery({
    queryKey: [...viewerKey, mediaItemId, watchState],
    queryFn: async () => (await usersApi.getCard(viewerId ?? '', mediaItemId)).progressHere,
    enabled: viewerId !== null && isNeeded,
    staleTime: 0,
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[viewerKey.length - 1] === viewerId ? previous : undefined,
  });

  if (isLoading) return undefined;
  return viewerId === null ? null : data;
}
