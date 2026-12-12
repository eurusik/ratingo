'use client';

import { useQuery } from '@tanstack/react-query';
import { MY_PEOPLE_KEY, orderCreditGroups, useCanReadPeople } from '@/entities/person';
import { peopleApi, type CreditGroup, type PersonProgress } from '@/shared/api';
import { yearFromDate } from '@/shared/lib';

const PROGRESS_FRESH_MS = 60 * 1000;

export function personProgressKey(tmdbId: number) {
  return [...MY_PEOPLE_KEY, 'progress', tmdbId] as const;
}

export interface ProgressLine {
  group: CreditGroup;
  seen: number;
  total: number;
}

export interface ProgressSummary {
  main: ProgressLine;
  others: ProgressLine[];
  next?: { title: string; year?: number; type: 'movie' | 'show'; slug: string };
}

export function summarizeProgress(progress: PersonProgress): ProgressSummary | undefined {
  const lines = orderCreditGroups(
    progress.groups.filter((group) => group.total > 0),
    progress.mainGroup,
  ).map(({ group, seen, total }) => ({ group, seen, total }));
  const [main, ...others] = lines;
  if (!main) return undefined;
  const next = progress.nextToWatch;
  return {
    main,
    others,
    next: next
      ? {
          title: next.title,
          year: yearFromDate(next.releaseDate),
          type: next.mediaType,
          slug: next.slug,
        }
      : undefined,
  };
}

export function expectedOtherLines(groupCount: number): number {
  return Math.max(groupCount - 1, 0);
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
