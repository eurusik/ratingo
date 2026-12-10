'use client';

import { useQuery } from '@tanstack/react-query';
import { MY_PEOPLE_KEY } from '@/entities/person';
import { peopleApi, type CreditGroup, type PersonProgress } from '@/shared/api';
import { yearFromDate } from '@/shared/lib';

const PROGRESS_FRESH_MS = 60 * 1000;

export function personProgressKey(tmdbId: number) {
  return [...MY_PEOPLE_KEY, 'progress', tmdbId] as const;
}

export interface ProgressSummary {
  group: CreditGroup;
  seen: number;
  total: number;
  next?: { title: string; year?: number; type: 'movie' | 'show'; slug: string };
}

export function summarizeProgress(
  progress: PersonProgress,
  mainGroup: CreditGroup | null,
): ProgressSummary | undefined {
  const group =
    progress.groups.find((candidate) => candidate.group === mainGroup) ?? progress.groups[0];
  if (!group || group.total === 0) return undefined;
  const next = progress.nextToWatch;
  return {
    group: group.group,
    seen: group.seen,
    total: group.total,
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

export function usePersonProgress(tmdbId: number) {
  return useQuery({
    queryKey: personProgressKey(tmdbId),
    queryFn: () => peopleApi.getProgress(tmdbId),
    staleTime: PROGRESS_FRESH_MS,
  });
}
