'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { ErrorCode, getApiErrorCode } from '@ratingo/web-core/api';
import { moderationApi, type Team } from '@/shared/api';
import { useModeratorRequest, type ModeratorRequest } from '@/shared/auth';
import { interpolate, useTranslation } from '@/shared/i18n';
import type { AppointedPerson } from './candidates';
import { TEAM_QUERY_KEY } from './team';

type AppointProblem = 'notFound' | 'isAdmin' | 'failed';

type AppointOutcome = { kind: 'done'; team: Team } | { kind: 'refused'; problem: AppointProblem };

async function appoint(userId: string, asModerator: ModeratorRequest): Promise<AppointOutcome> {
  try {
    return { kind: 'done', team: await asModerator(() => moderationApi.addModerator(userId)) };
  } catch (error) {
    const code = await getApiErrorCode(error);
    if (code === ErrorCode.RESOURCE_NOT_FOUND) return { kind: 'refused', problem: 'notFound' };
    if (code === ErrorCode.RESOURCE_CONFLICT) return { kind: 'refused', problem: 'isAdmin' };
    console.error('Appointing a moderator failed', { userId, error });
    return { kind: 'refused', problem: 'failed' };
  }
}

export function useAppointModerator({ id, username }: AppointedPerson, onDone: () => void) {
  const asModerator = useModeratorRequest();
  const { dict } = useTranslation();
  const queryClient = useQueryClient();
  const { done, doneText } = dict.appointModerator.confirm;
  const mutation = useMutation({
    mutationFn: () => appoint(id, asModerator),
    networkMode: 'always',
    onSuccess: async (outcome) => {
      if (outcome.kind === 'refused') return;
      await queryClient.cancelQueries({ queryKey: TEAM_QUERY_KEY });
      queryClient.setQueryData<Team>(TEAM_QUERY_KEY, outcome.team);
      void queryClient.invalidateQueries({ queryKey: TEAM_QUERY_KEY });
      toast.success(interpolate(done, { name: username }), { description: doneText });
      onDone();
    },
  });

  return {
    isPending: mutation.isPending,
    problem: mutation.data?.kind === 'refused' ? mutation.data.problem : undefined,
    send: () => {
      if (!mutation.isPending) mutation.mutate();
    },
  };
}
