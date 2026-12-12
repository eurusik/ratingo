'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MY_PEOPLE_KEY, orderCreditGroups, useCanReadPeople } from '@/entities/person';
import { peopleApi, type CreditGroup, type PersonCredit, type PersonProgress } from '@/shared/api';

const PROGRESS_FRESH_MS = 60 * 1000;

export function personProgressKey(tmdbId: number) {
  return [...MY_PEOPLE_KEY, 'progress', tmdbId] as const;
}

export interface ProgressLine {
  group: CreditGroup;
  seen: number;
  total: number;
}

type ProgressState = 'zero' | 'progress' | 'complete';

export type ProgressNextSlot = 'next' | 'start' | 'coming';

export interface ProgressNext {
  slot: ProgressNextSlot;
  title: string;
  type: 'movie' | 'show';
  slug: string;
  posterUrl?: string;
}

export interface ProgressSummary {
  state: ProgressState;
  main: ProgressLine;
  others: ProgressLine[];
  next?: ProgressNext;
}

const MAX_OTHER_LINES = 2;

function stateOf(main: ProgressLine): ProgressState {
  if (main.seen === 0) return 'zero';
  return main.seen >= main.total ? 'complete' : 'progress';
}

function nextToWatchOf(progress: PersonProgress, state: ProgressState): ProgressNext | undefined {
  const next = progress.nextToWatch;
  if (!next) return undefined;
  return {
    slot: state === 'zero' ? 'start' : 'next',
    title: next.title,
    type: next.mediaType,
    slug: next.slug,
    posterUrl: next.poster?.thumb,
  };
}

function comingNextOf(
  comingUp: readonly PersonCredit[],
  group: CreditGroup,
): ProgressNext | undefined {
  const credit = comingUp.find((item) => item.media && item.creditGroups.includes(group));
  if (!credit?.media) return undefined;
  return {
    slot: 'coming',
    title: credit.title,
    type: credit.mediaType,
    slug: credit.media.slug,
    posterUrl: credit.poster?.thumb,
  };
}

export function summarizeProgress(
  progress: PersonProgress,
  comingUp: readonly PersonCredit[] = [],
): ProgressSummary | undefined {
  const lines = orderCreditGroups(
    progress.groups.filter((group) => group.total > 0),
    progress.mainGroup,
  ).map(({ group, seen, total }) => ({ group, seen, total }));
  const [main, ...rest] = lines;
  if (!main) return undefined;
  const state = stateOf(main);
  return {
    state,
    main,
    others: rest
      .filter((line) => line.seen > 0)
      .sort((left, right) => right.seen - left.seen)
      .slice(0, MAX_OTHER_LINES),
    next:
      state === 'complete' ? comingNextOf(comingUp, main.group) : nextToWatchOf(progress, state),
  };
}

export type ProgressSlot =
  { kind: 'hidden' } | { kind: 'loading' } | { kind: 'ready'; summary: ProgressSummary };

const HIDDEN: ProgressSlot = { kind: 'hidden' };

const LOADING: ProgressSlot = { kind: 'loading' };

export function usePersonProgress(tmdbId: number, comingUp: readonly PersonCredit[]): ProgressSlot {
  const canRead = useCanReadPeople();
  const { data, isPending } = useQuery({
    queryKey: personProgressKey(tmdbId),
    queryFn: () => peopleApi.getProgress(tmdbId),
    enabled: canRead,
    staleTime: PROGRESS_FRESH_MS,
  });
  return useMemo(() => {
    if (!canRead) return HIDDEN;
    if (!data) return isPending ? LOADING : HIDDEN;
    const summary = summarizeProgress(data, comingUp);
    return summary ? { kind: 'ready', summary } : HIDDEN;
  }, [canRead, data, isPending, comingUp]);
}
