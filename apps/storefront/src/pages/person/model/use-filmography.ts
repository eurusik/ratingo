'use client';

import { useMemo } from 'react';
import { useInfiniteQuery, type InfiniteData } from '@tanstack/react-query';
import {
  peopleApi,
  SKIP_BROWSER_CACHE,
  type CreditGroup,
  type PersonCredit,
  type PersonCreditsPage,
  type PersonCreditsSort,
  type PersonPage,
} from '@/shared/api';
import { FILMOGRAPHY_PAGE_SIZE } from './filmography-paging';
import { creditKey, withoutCredits } from './person-credits';
import { personCreditsKey } from './person-queries';

export type CreditTypeFilter = 'all' | PersonCredit['mediaType'];

export interface FilmographyFilters {
  group: CreditGroup;
  type: CreditTypeFilter;
  sort: PersonCreditsSort;
}

export const CREDIT_SORTS = [
  'newest',
  'oldest',
  'top',
] as const satisfies readonly PersonCreditsSort[];

export const CREDIT_TYPES = ['all', 'movie', 'show'] as const satisfies readonly CreditTypeFilter[];

const FILMOGRAPHY_FRESH_MS = 5 * 60 * 1000;

function filmographyKey(tmdbId: number, filters: FilmographyFilters) {
  return [...personCreditsKey(tmdbId), filters.group, filters.type, filters.sort] as const;
}

export function defaultFilters(group: CreditGroup): FilmographyFilters {
  return { group, type: 'all', sort: 'newest' };
}

function isFirstServedPage(filters: FilmographyFilters, person: PersonPage): boolean {
  if (!person.defaultGroup) return false;
  const initial = defaultFilters(person.defaultGroup);
  return (
    filters.group === initial.group &&
    filters.type === initial.type &&
    filters.sort === initial.sort
  );
}

function firstPageOf(person: PersonPage): InfiniteData<PersonCreditsPage, number> {
  return {
    pages: [
      {
        group: person.defaultGroup,
        data: person.credits,
        meta: { offset: 0, count: person.credits.length, hasMore: person.hasMore },
      },
    ],
    pageParams: [0],
  };
}

function loadedCount(pages: readonly PersonCreditsPage[]): number {
  return pages.reduce((count, page) => count + page.data.length, 0);
}

function uniqueCredits(pages: readonly PersonCreditsPage[]): PersonCredit[] {
  const byKey = new Map<string, PersonCredit>();
  for (const credit of pages.flatMap((page) => page.data)) {
    const key = creditKey(credit);
    if (!byKey.has(key)) byKey.set(key, credit);
  }
  return [...byKey.values()];
}

interface FilmographyOptions {
  person: PersonPage;
  filters: FilmographyFilters;
  hidden: readonly PersonCredit[];
  loadedAt: number;
}

export function useFilmography({ person, filters, hidden, loadedAt }: FilmographyOptions) {
  const query = useInfiniteQuery({
    queryKey: filmographyKey(person.tmdbId, filters),
    queryFn: ({ pageParam }) =>
      peopleApi.getCredits(
        person.tmdbId,
        {
          group: filters.group,
          type: filters.type === 'all' ? undefined : filters.type,
          sort: filters.sort,
          limit: FILMOGRAPHY_PAGE_SIZE,
          offset: pageParam,
        },
        SKIP_BROWSER_CACHE,
      ),
    initialPageParam: 0,
    initialData: isFirstServedPage(filters, person) ? firstPageOf(person) : undefined,
    initialDataUpdatedAt: loadedAt,
    getNextPageParam: (lastPage, pages) =>
      lastPage.meta.hasMore && lastPage.data.length > 0 ? loadedCount(pages) : undefined,
    staleTime: FILMOGRAPHY_FRESH_MS,
    gcTime: FILMOGRAPHY_FRESH_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  const pages = query.data?.pages;
  const credits = useMemo(
    () => (pages ? withoutCredits(uniqueCredits(pages), hidden) : []),
    [pages, hidden],
  );

  return { query, credits };
}
