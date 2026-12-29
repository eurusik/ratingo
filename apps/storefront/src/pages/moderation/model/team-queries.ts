'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { ErrorCode, getApiErrorCode } from '@ratingo/web-core/api';
import {
  MODERATION_QUERY_KEY,
  useModeratorRequest,
  type ModeratorRequest,
} from '@/features/fix-text';
import { moderationApi, type Team } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';

const TEAM_KEY = [...MODERATION_QUERY_KEY, 'team'] as const;

type AddModeratorProblem = 'notFound' | 'isAdmin' | 'failed';

type AddModeratorOutcome =
  { kind: 'added'; team: Team } | { kind: 'refused'; problem: AddModeratorProblem };

export function useTeam() {
  const asModerator = useModeratorRequest();

  return useQuery({
    queryKey: TEAM_KEY,
    queryFn: ({ signal }) => asModerator(() => moderationApi.getTeam(signal)),
  });
}

async function addModerator(
  username: string,
  asModerator: ModeratorRequest,
): Promise<AddModeratorOutcome> {
  try {
    return { kind: 'added', team: await asModerator(() => moderationApi.addModerator(username)) };
  } catch (error) {
    const code = await getApiErrorCode(error);
    if (code === ErrorCode.RESOURCE_NOT_FOUND) return { kind: 'refused', problem: 'notFound' };
    if (code === ErrorCode.RESOURCE_CONFLICT) return { kind: 'refused', problem: 'isAdmin' };
    console.error('Adding a moderator failed', { error });
    return { kind: 'refused', problem: 'failed' };
  }
}

export function useAddModerator(onAdded: () => void) {
  const asModerator = useModeratorRequest();
  const { dict } = useTranslation();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (username: string) => addModerator(username, asModerator),
    networkMode: 'always',
    onSuccess: async (outcome) => {
      if (outcome.kind === 'refused') return;
      await queryClient.cancelQueries({ queryKey: TEAM_KEY });
      queryClient.setQueryData<Team>(TEAM_KEY, outcome.team);
      toast.success(dict.moderation.team.add.done);
      onAdded();
    },
  });

  return {
    isPending: mutation.isPending,
    problem: mutation.data?.kind === 'refused' ? mutation.data.problem : undefined,
    forgetProblem: () => {
      if (mutation.data) mutation.reset();
    },
    send: (username: string) => {
      if (!mutation.isPending) mutation.mutate(username);
    },
  };
}

export function useRemoveModerator() {
  const asModerator = useModeratorRequest();
  const { dict } = useTranslation();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userId: string) => asModerator(() => moderationApi.removeModerator(userId)),
    networkMode: 'always',
    onMutate: async (userId) => {
      await queryClient.cancelQueries({ queryKey: TEAM_KEY });
      const before = queryClient.getQueryData<Team>(TEAM_KEY);
      queryClient.setQueryData<Team>(
        TEAM_KEY,
        (team) => team && { members: team.members.filter(({ id }) => id !== userId) },
      );
      return { before };
    },
    onError: (error, userId, context) => {
      console.error('Removing a moderator failed', { userId, error });
      queryClient.setQueryData(TEAM_KEY, context?.before);
      toast.danger(dict.moderation.team.remove.failed);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: TEAM_KEY }),
  });
}
