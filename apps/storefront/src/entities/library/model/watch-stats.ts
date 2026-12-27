'use client';

import { useCallback } from 'react';
import {
  queryOptions,
  useQuery,
  useQueryClient,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { libraryApi, type WatchStats } from '@/shared/api';
import { LIBRARY_LISTS_KEY } from './library-keys';

const STATS_STALE_MS = 60 * 1000;
const LATEST_PERIOD = 'latest';

export type WatchPeriodMode = WatchStats['period']['mode'];

export interface WatchPeriod {
  mode: WatchPeriodMode;
  at?: string;
}

function viewerStatsKey(viewerId: string | null) {
  return [...LIBRARY_LISTS_KEY, viewerId, 'watch-stats'] as const;
}

function watchStatsKey(viewerId: string | null, { mode, at }: WatchPeriod, timeZone: string) {
  return [...viewerStatsKey(viewerId), timeZone, mode, at ?? LATEST_PERIOD] as const;
}

function isOfSameViewer(queryKey: QueryKey, viewerId: string | null): boolean {
  return viewerStatsKey(viewerId).every((part, index) => queryKey[index] === part);
}

function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

async function loadStats(
  client: QueryClient,
  viewerId: string | null,
  period: WatchPeriod,
  timeZone: string,
): Promise<WatchStats> {
  const stats = await libraryApi.getWatchStats({
    period: period.mode,
    at: period.at,
    tz: timeZone,
  });
  const { mode, key } = stats.period;
  if (period.at === undefined && key !== null) {
    client.setQueryData(watchStatsKey(viewerId, { mode, at: key }, timeZone), stats);
  }
  return stats;
}

function watchStatsOptions(viewerId: string | null, period: WatchPeriod) {
  const timeZone = deviceTimeZone();
  return queryOptions({
    queryKey: watchStatsKey(viewerId, period, timeZone),
    queryFn: ({ client }) => loadStats(client, viewerId, period, timeZone),
    staleTime: STATS_STALE_MS,
  });
}

export function useWatchStats(period: WatchPeriod) {
  const { user, isAuthenticated } = useAuth();
  const viewerId = user?.id ?? null;
  return useQuery({
    ...watchStatsOptions(viewerId, period),
    enabled: isAuthenticated,
    placeholderData: (previous, previousQuery) =>
      previousQuery && isOfSameViewer(previousQuery.queryKey, viewerId) ? previous : undefined,
  });
}

export function usePrefetchWatchStats(): (period: WatchPeriod) => void {
  const { user } = useAuth();
  const viewerId = user?.id ?? null;
  const client = useQueryClient();
  return useCallback(
    (period) => void client.prefetchQuery(watchStatsOptions(viewerId, period)),
    [client, viewerId],
  );
}
