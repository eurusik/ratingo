'use client';

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { useMediaState } from '@/entities/library';
import { usersApi } from '@/shared/api';
import type { ViewerProgress } from './progress';

export function useViewerProgress(mediaItemId: string, isNeeded: boolean): ViewerProgress {
  const { user, isLoading } = useAuth();
  const watchState = useMediaState(mediaItemId).mediaState?.state ?? null;
  const viewerId = user?.id ?? null;
  const { data } = useQuery({
    queryKey: ['reviews', 'viewer-progress', mediaItemId, viewerId, watchState],
    queryFn: async () => (await usersApi.getCard(viewerId ?? '', mediaItemId)).progressHere,
    enabled: viewerId !== null && isNeeded,
    staleTime: 0,
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[3] === viewerId ? previous : undefined,
  });

  if (isLoading) return undefined;
  return viewerId === null ? null : data;
}
