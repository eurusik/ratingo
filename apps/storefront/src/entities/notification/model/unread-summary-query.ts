import { queryOptions } from '@tanstack/react-query';
import { notificationsApi } from '@/shared/api';
import { UNREAD_COUNT_KEY } from './notification-keys';

export const unreadSummaryQuery = queryOptions({
  queryKey: UNREAD_COUNT_KEY,
  queryFn: () => notificationsApi.unreadSummary(),
});
