'use client';

import { useInfiniteQuery, useQuery, type QueryKey } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { LIBRARY_LISTS_KEY, librarySearchKeyPart } from '@/entities/library';
import {
  calendarApi,
  fetchAllPages,
  libraryApi,
  type LibraryPageQuery,
  type MediaType,
  type SavedItem,
  type UserMediaState,
} from '@/shared/api';
import { SERVICE_TIME_ZONE } from '@/shared/config';
import { mergeSaved } from './plan-order';
import { toHistoryRows, type HistoryRow } from './history-months';

const PAGE_SIZE = 100;
const LIST_STALE_MS = 60 * 1000;
const RECENT_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

type Page<T> = { data: T[]; meta: { hasMore?: boolean } };

function fetchAll<T>(load: (query: LibraryPageQuery) => Promise<Page<T>>): Promise<T[]> {
  return fetchAllPages(PAGE_SIZE, load);
}

function libraryListKey(viewerId: string | null, list: string) {
  return [...LIBRARY_LISTS_KEY, viewerId, list] as const;
}

function useLibraryQuery<T>(list: string, load: () => Promise<T>) {
  const { user, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: libraryListKey(user?.id ?? null, list),
    queryFn: load,
    enabled: isAuthenticated,
    staleTime: LIST_STALE_MS,
  });
}

function useSearchableLibraryQuery<T>(
  list: string,
  term: string | undefined,
  load: (q: string | undefined) => Promise<T>,
) {
  const { user, isAuthenticated } = useAuth();
  const listKey = libraryListKey(user?.id ?? null, list);
  return useQuery({
    queryKey: [...listKey, ...librarySearchKeyPart(term)],
    queryFn: () => load(term),
    enabled: isAuthenticated,
    staleTime: LIST_STALE_MS,
    placeholderData: (previous, previousQuery) =>
      previousQuery && isSameList(previousQuery.queryKey, listKey) ? previous : undefined,
  });
}

function isSameList(queryKey: QueryKey, listKey: QueryKey): boolean {
  return listKey.every((part, index) => queryKey[index] === part);
}

const serviceDateKey = new Intl.DateTimeFormat('en-CA', {
  timeZone: SERVICE_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function dateKey(at: number): string {
  return serviceDateKey.format(at);
}

function loadRecentEpisodes() {
  return calendarApi.getRange({
    startDate: dateKey(Date.now() - (RECENT_DAYS - 1) * DAY_MS),
    days: RECENT_DAYS,
    personalized: true,
    type: 'show',
  });
}

const loadWatching = (q?: string) =>
  fetchAll<UserMediaState>((query) =>
    libraryApi.getHistory({ ...query, state: 'watching', type: 'show', q }),
  );

const loadCaughtUp = (q?: string) =>
  fetchAll<UserMediaState>((query) => libraryApi.getCaughtUp({ ...query, type: 'show', q }));

const loadPaused = (q?: string) =>
  fetchAll<UserMediaState>((query) => libraryApi.getPaused({ ...query, q }));

const loadDropped = (q?: string) =>
  fetchAll<UserMediaState>((query) => libraryApi.getDropped({ ...query, q }));

async function loadPlan(q?: string) {
  const [forLater, considering] = await Promise.all([
    fetchAll<SavedItem>((query) => libraryApi.getSaved('for_later', { ...query, q })),
    fetchAll<SavedItem>((query) => libraryApi.getSaved('considering', { ...query, q })),
  ]);
  return mergeSaved(forLater, considering);
}

export function useWatchingLists(term?: string) {
  const watching = useSearchableLibraryQuery('watching', term, loadWatching);
  const caughtUp = useSearchableLibraryQuery('caught-up', term, loadCaughtUp);
  const recent = useLibraryQuery('recent-episodes', loadRecentEpisodes);
  return { watching, caughtUp, recent };
}

export function useShelfLists(term?: string) {
  const paused = useSearchableLibraryQuery('paused', term, loadPaused);
  const dropped = useSearchableLibraryQuery('dropped', term, loadDropped);
  return { paused, dropped };
}

export function usePlanList(term?: string) {
  return useSearchableLibraryQuery('plan', term, loadPlan);
}

const HISTORY_PAGE_SIZE = 20;

interface HistoryPage {
  rows: HistoryRow[];
  hasMore: boolean;
  total?: number;
}

export function useHistoryPages(type: MediaType | undefined, term: string | undefined) {
  const { user, isAuthenticated } = useAuth();
  const listKey = libraryListKey(user?.id ?? null, 'history');
  return useInfiniteQuery({
    queryKey: [...listKey, 'pages', type ?? 'all', ...librarySearchKeyPart(term)],
    queryFn: async ({ pageParam }): Promise<HistoryPage> => {
      const page = await libraryApi.getHistory({
        limit: HISTORY_PAGE_SIZE,
        offset: pageParam,
        state: 'completed',
        type,
        q: term,
      });
      return {
        rows: toHistoryRows(page.data),
        hasMore: page.meta.hasMore ?? false,
        total: page.meta.total,
      };
    },
    initialPageParam: 0,
    getNextPageParam: (last, pages) =>
      last.hasMore ? pages.length * HISTORY_PAGE_SIZE : undefined,
    placeholderData: (previous, previousQuery) =>
      previousQuery && isSameList(previousQuery.queryKey, listKey) ? previous : undefined,
    enabled: isAuthenticated,
    staleTime: LIST_STALE_MS,
  });
}
