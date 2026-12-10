'use client';

import { useMemo } from 'react';
import { useInfiniteQuery, type InfiniteData } from '@tanstack/react-query';
import {
  peopleApi,
  type CreditGroup,
  type PersonCredit,
  type PersonCreditsPage,
  type PersonCreditsSort,
  type PersonPage,
} from '@/shared/api';
import { creditKey, withoutCredits } from './person-credits';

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

export const FILMOGRAPHY_PAGE_SIZE = 24;

const FILMOGRAPHY_FRESH_MS = 5 * 60 * 1000;

export const PERSON_CREDITS_KEY = ['person-credits'] as const;

export function filmographyKey(tmdbId: number, filters: FilmographyFilters) {
  return [...PERSON_CREDITS_KEY, tmdbId, filters.group, filters.type, filters.sort] as const;
}

export function defaultFilters(group: CreditGroup): FilmographyFilters {
  return { group, type: 'all', sort: 'newest' };
}

function isDefault(filters: FilmographyFilters, group: CreditGroup): boolean {
  const initial = defaultFilters(group);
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
  defaultGroup: CreditGroup;
  filters: FilmographyFilters;
  hidden: readonly PersonCredit[];
  loadedAt: number;
}

export function useFilmography({
  person,
  defaultGroup,
  filters,
  hidden,
  loadedAt,
}: FilmographyOptions) {
  const query = useInfiniteQuery({
    queryKey: filmographyKey(person.tmdbId, filters),
    queryFn: ({ pageParam }) =>
      peopleApi.getCredits(person.tmdbId, {
        group: filters.group,
        type: filters.type === 'all' ? undefined : filters.type,
        sort: filters.sort,
        limit: FILMOGRAPHY_PAGE_SIZE,
        offset: pageParam,
      }),
    initialPageParam: 0,
    initialData: isDefault(filters, defaultGroup) ? firstPageOf(person) : undefined,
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

  return { query, credits, loaded: pages ? loadedCount(pages) : 0 };
}
