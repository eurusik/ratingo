'use client';

import { useQuery } from '@tanstack/react-query';
import { MODERATION_QUERY_KEY, moderationApi, type TeamCandidate } from '@/shared/api';
import { useModeratorRequest } from '@/shared/auth';
import { useSearchTerm } from '@/shared/lib';

const CANDIDATES_KEY = [...MODERATION_QUERY_KEY, 'candidates'] as const;

const MIN_NAME_LENGTH = 2;

export type AppointedPerson = Pick<TeamCandidate, 'id' | 'username'>;

function nameIn(typed: string): string {
  return typed.trim().replace(/^@/, '');
}

export function useCandidates(typed: string) {
  const asModerator = useModeratorRequest();
  const name = nameIn(typed);
  const term = useSearchTerm(name) ?? '';
  const canSearch = name.length >= MIN_NAME_LENGTH;
  const query = useQuery({
    queryKey: [...CANDIDATES_KEY, term],
    queryFn: ({ signal }) => asModerator(() => moderationApi.findCandidates(term, signal)),
    enabled: canSearch && term.length >= MIN_NAME_LENGTH,
    placeholderData: (previous) => previous,
    gcTime: 0,
  });

  return {
    canSearch,
    people: query.data?.people,
    hasFailed: query.isError,
    isOutdated: query.isPlaceholderData || term !== name,
    isRetrying: query.isFetching,
    retry: () => void query.refetch(),
  };
}

export function useCandidate({ id, username }: AppointedPerson, known?: TeamCandidate) {
  const asModerator = useModeratorRequest();

  return useQuery({
    queryKey: [...CANDIDATES_KEY, 'person', id],
    queryFn: async ({ signal }) => {
      const { people } = await asModerator(() => moderationApi.findCandidates(username, signal));
      const candidate = people.find((person) => person.id === id);
      if (!candidate) throw new Error('The person is not among the people with this name');
      return candidate;
    },
    initialData: known,
    staleTime: Infinity,
    gcTime: 0,
  });
}
