'use client';

import { useCallback, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { peopleApi, SKIP_BROWSER_CACHE, type PersonPage } from '@/shared/api';
import { isAutomatedBrowser } from '@/shared/visitor';
import { personKey } from './person-queries';

export const STUB_RETRY_MS = 11 * 1000;

export const STUB_RETRIES = 6;

export type StubStatus = 'complete' | 'loading' | 'failed';

const PERSON_FRESH_MS = 5 * 60 * 1000;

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
  const freshFor = initial.isStub ? STUB_RETRY_MS : PERSON_FRESH_MS;
  const [inAutomatedBrowser] = useState(isAutomatedBrowser);
  const pollsStub = initial.isStub && !inAutomatedBrowser;
  const { data, dataUpdatedAt, refetch } = useQuery({
    queryKey: personKey(initial.tmdbId),
    queryFn: () => peopleApi.getPerson(initial.tmdbId, { cache: SKIP_BROWSER_CACHE }),
    initialData: initial,
    initialDataUpdatedAt: loadedAt,
    staleTime: freshFor,
    gcTime: freshFor,
    retry: false,
    refetchInterval: ({ state }) =>
      pollsStub && state.data?.isStub && attemptsOf(state) - roundStart < STUB_RETRIES
        ? STUB_RETRY_MS
        : false,
    refetchOnMount: pollsStub,
    refetchOnReconnect: pollsStub,
    refetchOnWindowFocus: false,
  });

  const fetches = queryClient.getQueryState(personKey(initial.tmdbId)) ?? NO_FETCHES;
  const isFetchedHere = fetches.dataUpdateCount > 0;
  const person = isFetchedHere ? data : initial;
  const attempts = attemptsOf(fetches);
  const retryStub = useCallback(() => {
    setRoundStart(attempts);
    void refetch();
  }, [attempts, refetch]);

  return {
    person,
    stub: stubStatusOf(person, attempts - roundStart),
    retryStub,
    loadedAt: isFetchedHere ? dataUpdatedAt : loadedAt,
  };
}
