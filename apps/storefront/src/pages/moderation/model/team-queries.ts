'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { TEAM_QUERY_KEY } from '@/features/appoint-moderator';
import { moderationApi, type Team } from '@/shared/api';
import { useModeratorRequest } from '@/shared/auth';
import { useTranslation } from '@/shared/i18n';

export function useRoleHistory() {
  const asModerator = useModeratorRequest();

  return useQuery({
    queryKey: [...TEAM_QUERY_KEY, 'history'],
    queryFn: ({ signal }) => asModerator(() => moderationApi.getRoleHistory(signal)),
  });
}

export function useRemoveModerator() {
  const asModerator = useModeratorRequest();
  const { dict } = useTranslation();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userId: string) => asModerator(() => moderationApi.removeModerator(userId)),
    networkMode: 'always',
    onMutate: async (userId) => {
      await queryClient.cancelQueries({ queryKey: TEAM_QUERY_KEY });
      const before = queryClient.getQueryData<Team>(TEAM_QUERY_KEY);
      queryClient.setQueryData<Team>(
        TEAM_QUERY_KEY,
        (team) => team && { members: team.members.filter(({ id }) => id !== userId) },
      );
      return { before };
    },
    onError: (error, userId, context) => {
      console.error('Removing a moderator failed', { userId, error });
      queryClient.setQueryData(TEAM_QUERY_KEY, context?.before);
      toast.danger(dict.moderation.team.remove.failed);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: TEAM_QUERY_KEY }),
  });
}
