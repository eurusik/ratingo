import type { InfiniteData, Query, QueryClient } from '@tanstack/react-query';
import { interruptFetches } from '@ratingo/web-core/query';
import type { NotificationList } from '@/shared/api';
import { withThreadMuted } from './discussion';
import { NOTIFICATIONS_KEY, isNotificationList } from './notification-keys';

type CachedNotifications = NotificationList | InfiniteData<NotificationList>;

function listWithThreadMuted(
  list: NotificationList,
  reviewId: string,
  isMuted: boolean,
): NotificationList {
  return { ...list, data: list.data.map((item) => withThreadMuted(item, reviewId, isMuted)) };
}

function patchCached(
  cached: CachedNotifications,
  reviewId: string,
  isMuted: boolean,
): CachedNotifications {
  if ('pages' in cached) {
    return {
      ...cached,
      pages: cached.pages.map((page) => listWithThreadMuted(page, reviewId, isMuted)),
    };
  }
  return listWithThreadMuted(cached, reviewId, isMuted);
}

function isLoadedList(query: Query): boolean {
  return query.state.data !== undefined && isNotificationList(query);
}

export async function patchNotificationThreadMute(
  queryClient: QueryClient,
  reviewId: string,
  isMuted: boolean,
): Promise<void> {
  const filters = { queryKey: NOTIFICATIONS_KEY, predicate: isLoadedList };
  await interruptFetches(queryClient, filters);
  queryClient.setQueriesData<CachedNotifications>(filters, (cached) =>
    cached === undefined ? cached : patchCached(cached, reviewId, isMuted),
  );
}
