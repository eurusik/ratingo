'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import type { NotificationList } from '@/shared/api';
import { notificationArrival } from './notification-arrival';
import { NOTIFICATIONS_KEY, isNotificationList } from './notification-keys';
import { unreadSummaryQuery } from './unread-summary-query';

const CHECK_EVERY_MS = 60 * 1000;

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
    void queryClient.invalidateQueries({
      queryKey: NOTIFICATIONS_KEY,
      predicate: isNotificationList,
    });
  }, [queryClient, summary, dataUpdatedAt]);
}

export function useConfirmedUnread(): { count: number; confirmedAt: number } | null {
  const { isAuthenticated } = useAuth();
  const { data, dataUpdatedAt } = useQuery({ ...unreadSummaryQuery, enabled: false });
  if (!isAuthenticated || !data || !isFromThisVisit(dataUpdatedAt)) return null;
  return { count: data.unreadCount, confirmedAt: dataUpdatedAt };
}

export function useNotificationCenter(shown: NotificationList | undefined): void {
  const newestShownAt = shown?.data[0]?.createdAt;
  const shownUnreadCount = shown?.unreadCount;
  const isListShown = shown !== undefined;

  useEffect(() => {
    if (isListShown) return notificationArrival.openCenter();
  }, [isListShown]);

  useEffect(() => {
    if (shownUnreadCount === undefined) return;
    notificationArrival.markSeen(newestShownAt, shownUnreadCount);
  }, [newestShownAt, shownUnreadCount]);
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

export function useIsNotificationCenterOpen(): boolean {
  return useSyncExternalStore(
    notificationArrival.subscribe,
    notificationArrival.isCenterOpen,
    () => false,
  );
}
