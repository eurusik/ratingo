'use client';

import { useCallback } from 'react';
import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { MODERATION_QUERY_KEY, moderationApi } from '@/shared/api';
import { useModeratorRequest, type ModeratorRequest } from '@/shared/auth';

export function moderatedStillsKey(mediaItemId: string) {
  return [...MODERATION_QUERY_KEY, 'title-stills', mediaItemId] as const;
}

function moderatedStillsQuery(mediaItemId: string, asModerator: ModeratorRequest) {
  return queryOptions({
    queryKey: moderatedStillsKey(mediaItemId),
    queryFn: ({ signal }) =>
      asModerator(() => moderationApi.getModeratedStills(mediaItemId, signal)),
    staleTime: 0,
  });
}

export function useModeratedStills(mediaItemId: string, isEnabled: boolean) {
  const asModerator = useModeratorRequest();
  return useQuery({ ...moderatedStillsQuery(mediaItemId, asModerator), enabled: isEnabled });
}

export function usePrefetchModeratedStills(mediaItemId: string): () => void {
  const queryClient = useQueryClient();
  const asModerator = useModeratorRequest();
  return useCallback(() => {
    void queryClient.prefetchQuery(moderatedStillsQuery(mediaItemId, asModerator));
  }, [queryClient, mediaItemId, asModerator]);
}
