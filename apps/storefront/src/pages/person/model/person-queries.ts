import type { QueryClient } from '@tanstack/react-query';

const PERSON_KEY = ['person'] as const;

const PERSON_CREDITS_KEY = ['person-credits'] as const;

export function personKey(tmdbId: number) {
  return [...PERSON_KEY, tmdbId] as const;
}

export function personCreditsKey(tmdbId: number) {
  return [...PERSON_CREDITS_KEY, tmdbId] as const;
}

export async function refetchPeopleCatalog(queryClient: QueryClient) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: PERSON_KEY, refetchType: 'all' }),
    queryClient.invalidateQueries({ queryKey: PERSON_CREDITS_KEY, refetchType: 'all' }),
  ]);
}
