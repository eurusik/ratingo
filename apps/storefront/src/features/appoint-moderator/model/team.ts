'use client';

import { useQuery } from '@tanstack/react-query';
import { MODERATION_QUERY_KEY, moderationApi } from '@/shared/api';
import { useModeratorRequest } from '@/shared/auth';

export const TEAM_QUERY_KEY = [...MODERATION_QUERY_KEY, 'team'] as const;

export function useTeam() {
  const asModerator = useModeratorRequest();

  return useQuery({
    queryKey: TEAM_QUERY_KEY,
    queryFn: ({ signal }) => asModerator(() => moderationApi.getTeam(signal)),
  });
}
