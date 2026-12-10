'use client';

import { useCallback, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { peopleApi, type PersonPage } from '@/shared/api';

export const STUB_RETRY_MS = 11 * 1000;

export const STUB_RETRIES = 6;

export type StubStatus = 'complete' | 'loading' | 'failed';

function personKey(tmdbId: number) {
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

function stubStatusOf(person: PersonPage, attemptsThisRound: number): StubStatus {
  if (!person.isStub) return 'complete';
  return attemptsThisRound >= STUB_RETRIES ? 'failed' : 'loading';
}

export function usePersonPage(initial: PersonPage, loadedAt: number) {
  const queryClient = useQueryClient();
  const [roundStart, setRoundStart] = useState(0);
  const query = useQuery({
    queryKey: personKey(initial.tmdbId),
    queryFn: () => peopleApi.getPerson(initial.tmdbId),
    initialData: initial,
    initialDataUpdatedAt: loadedAt,
    enabled: initial.isStub,
    staleTime: STUB_RETRY_MS,
    gcTime: STUB_RETRY_MS,
    retry: false,
    refetchInterval: ({ state }) =>
      state.data?.isStub && attemptsOf(state) - roundStart < STUB_RETRIES ? STUB_RETRY_MS : false,
    refetchOnWindowFocus: false,
  });

  const person = initial.isStub ? query.data : initial;
  const attempts = attemptsOf(queryClient.getQueryState(personKey(initial.tmdbId)) ?? NO_FETCHES);
  const { refetch } = query;
  const retryStub = useCallback(() => {
    setRoundStart(attempts);
    void refetch();
  }, [attempts, refetch]);

  return {
    person,
    stub: stubStatusOf(person, attempts - roundStart),
    retryStub,
    loadedAt: initial.isStub ? query.dataUpdatedAt : loadedAt,
  };
}
