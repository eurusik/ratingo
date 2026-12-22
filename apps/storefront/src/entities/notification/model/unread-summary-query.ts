import { queryOptions } from '@tanstack/react-query';
import { notificationsApi, type UnreadSummary } from '@/shared/api';
import { UNREAD_COUNT_KEY } from './notification-keys';

export interface CachedUnreadSummary extends UnreadSummary {
  countOnServer: number;
}

async function fetchUnreadSummary(): Promise<CachedUnreadSummary> {
  const summary = await notificationsApi.unreadSummary();
  return { ...summary, countOnServer: summary.unreadCount };
}

export const unreadSummaryQuery = queryOptions({
  queryKey: UNREAD_COUNT_KEY,
  queryFn: fetchUnreadSummary,
});
