'use client';

import { useQuery } from '@tanstack/react-query';
import { MODERATION_QUERY_KEY, moderationApi, type ImageKind } from '@/shared/api';
import { useModeratorRequest } from '@/shared/auth';

const FRESH_MS = 5 * 60 * 1000;

export function useTitleImages(mediaItemId: string, kind: ImageKind, isOpen: boolean) {
  const asModerator = useModeratorRequest();

  return useQuery({
    queryKey: [...MODERATION_QUERY_KEY, 'title-images', mediaItemId, kind],
    queryFn: ({ signal }) =>
      asModerator(() => moderationApi.getTitleImages(mediaItemId, kind, signal)),
    enabled: isOpen,
    staleTime: ({ state }) => (state.data?.hasTmdbFailed ? 0 : FRESH_MS),
  });
}
