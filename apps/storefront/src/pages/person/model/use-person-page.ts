'use client';

import { useQuery, useQueryClient, type Query } from '@tanstack/react-query';
import { peopleApi, type PersonPage } from '@/shared/api';

export const STUB_RETRY_MS = 11 * 1000;

export const STUB_RETRIES = 6;

export type StubStatus = 'complete' | 'loading' | 'failed';

export function personKey(tmdbId: number) {
  return ['person', tmdbId] as const;
}

interface FetchCounts {
  dataUpdateCount: number;
  errorUpdateCount: number;
}

const NO_FETCHES: FetchCounts = { dataUpdateCount: 0, errorUpdateCount: 0 };

function attemptsOf({ dataUpdateCount, errorUpdateCount }: FetchCounts): number {
  return dataUpdateCount + errorUpdateCount;
}

function keepsPolling({ state }: Query<PersonPage>): number | false {
  return state.data?.isStub && attemptsOf(state) < STUB_RETRIES ? STUB_RETRY_MS : false;
}

export function usePersonPage(initial: PersonPage, loadedAt: number) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: personKey(initial.tmdbId),
    queryFn: () => peopleApi.getPerson(initial.tmdbId),
    initialData: initial,
    initialDataUpdatedAt: loadedAt,
    enabled: initial.isStub,
    staleTime: STUB_RETRY_MS,
    gcTime: STUB_RETRY_MS,
    retry: false,
    refetchInterval: keepsPolling,
    refetchOnWindowFocus: false,
  });

  const person = initial.isStub ? query.data : initial;
  const attempts = attemptsOf(queryClient.getQueryState(personKey(initial.tmdbId)) ?? NO_FETCHES);
  const stub: StubStatus = !person.isStub
    ? 'complete'
    : attempts >= STUB_RETRIES
      ? 'failed'
      : 'loading';

  return { person, stub, loadedAt: initial.isStub ? query.dataUpdatedAt : loadedAt };
}
