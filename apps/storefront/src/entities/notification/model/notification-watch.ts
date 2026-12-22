'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import type { NotificationItem } from '@/shared/api';
import { notificationArrival } from './notification-arrival';
import { NOTIFICATIONS_KEY, UNREAD_COUNT_KEY } from './notification-keys';
import { unreadSummaryQuery } from './unread-summary-query';

const CHECK_EVERY_MS = 60 * 1000;

function isList({ queryKey }: { queryKey: QueryKey }): boolean {
  return !UNREAD_COUNT_KEY.every((part, index) => queryKey[index] === part);
}

function isFromThisVisit(updatedAt: number): boolean {
  return updatedAt >= performance.timeOrigin;
}

export function useWatchNotifications(): void {
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  const { data: summary, dataUpdatedAt } = useQuery({
    ...unreadSummaryQuery,
    enabled: isAuthenticated,
    staleTime: 0,
    refetchInterval: CHECK_EVERY_MS,
    refetchOnWindowFocus: 'always',
  });

  useEffect(() => {
    if (!summary || !isFromThisVisit(dataUpdatedAt)) return;
    if (!notificationArrival.observe(summary)) return;
    void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY, predicate: isList });
  }, [queryClient, summary, dataUpdatedAt]);
}

export function useNotificationCenter(shownItems: readonly NotificationItem[]): void {
  const newestShownAt = shownItems[0]?.createdAt;

  useEffect(() => notificationArrival.openCenter(), []);

  useEffect(() => {
    if (newestShownAt) notificationArrival.markSeen(newestShownAt);
  }, [newestShownAt]);
}

export function takeArrival(): boolean {
  return notificationArrival.take();
}

export function useIsArrivalWaiting(): boolean {
  return useSyncExternalStore(
    notificationArrival.subscribe,
    notificationArrival.isWaiting,
    () => false,
  );
}
