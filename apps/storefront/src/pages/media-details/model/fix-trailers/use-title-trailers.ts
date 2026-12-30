'use client';

import { useQuery } from '@tanstack/react-query';
import { MODERATION_QUERY_KEY, moderationApi } from '@/shared/api';
import { useModeratorRequest } from '@/shared/auth';

export function titleTrailersKey(mediaItemId: string) {
  return [...MODERATION_QUERY_KEY, 'title-trailers', mediaItemId] as const;
}

export function useTitleTrailers(mediaItemId: string, isEnabled: boolean) {
  const asModerator = useModeratorRequest();

  return useQuery({
    queryKey: titleTrailersKey(mediaItemId),
    queryFn: ({ signal }) => asModerator(() => moderationApi.getTitleTrailers(mediaItemId, signal)),
    enabled: isEnabled,
    staleTime: 0,
  });
}
