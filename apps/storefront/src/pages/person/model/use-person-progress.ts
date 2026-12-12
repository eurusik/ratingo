'use client';

import { useQuery } from '@tanstack/react-query';
import { MY_PEOPLE_KEY, orderCreditGroups, useCanReadPeople } from '@/entities/person';
import { peopleApi, type CreditGroup, type PersonProgress } from '@/shared/api';

const PROGRESS_FRESH_MS = 60 * 1000;

export function personProgressKey(tmdbId: number) {
  return [...MY_PEOPLE_KEY, 'progress', tmdbId] as const;
}

export interface ProgressLine {
  group: CreditGroup;
  seen: number;
  total: number;
}

export interface ProgressNext {
  title: string;
  type: 'movie' | 'show';
  slug: string;
  posterUrl?: string;
}

export interface ProgressSummary {
  main: ProgressLine;
  others: ProgressLine[];
  next?: ProgressNext;
}

const MAX_OTHER_LINES = 2;

export function summarizeProgress(progress: PersonProgress): ProgressSummary | undefined {
  const lines = orderCreditGroups(
    progress.groups.filter((group) => group.total > 0),
    progress.mainGroup,
  ).map(({ group, seen, total }) => ({ group, seen, total }));
  const [main, ...rest] = lines;
  if (!main) return undefined;
  const next = progress.nextToWatch;
  return {
    main,
    others: rest
      .filter((line) => line.seen > 0)
      .sort((left, right) => right.seen - left.seen)
      .slice(0, MAX_OTHER_LINES),
    next: next
      ? {
          title: next.title,
          type: next.mediaType,
          slug: next.slug,
          posterUrl: next.poster?.thumb,
        }
      : undefined,
  };
}

export type ProgressSlot =
  { kind: 'hidden' } | { kind: 'loading' } | { kind: 'ready'; summary: ProgressSummary };

const HIDDEN: ProgressSlot = { kind: 'hidden' };

const LOADING: ProgressSlot = { kind: 'loading' };

export function usePersonProgress(tmdbId: number): ProgressSlot {
  const canRead = useCanReadPeople();
  const { data, isPending } = useQuery({
    queryKey: personProgressKey(tmdbId),
    queryFn: () => peopleApi.getProgress(tmdbId),
    enabled: canRead,
    staleTime: PROGRESS_FRESH_MS,
  });
  if (!canRead) return HIDDEN;
  if (!data) return isPending ? LOADING : HIDDEN;
  const summary = summarizeProgress(data);
  return summary ? { kind: 'ready', summary } : HIDDEN;
}
