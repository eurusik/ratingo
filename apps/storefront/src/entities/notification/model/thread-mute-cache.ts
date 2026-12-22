import type { InfiniteData, Query, QueryClient } from '@tanstack/react-query';
import { interruptFetches } from '@ratingo/web-core/query';
import type { NotificationItem, NotificationList } from '@/shared/api';
import { NOTIFICATIONS_KEY } from './notification-keys';

type CachedNotifications = NotificationList | InfiniteData<NotificationList> | number;

function withThreadMuted(
  list: NotificationList,
  reviewId: string,
  isMuted: boolean,
): NotificationList {
  const update = (item: NotificationItem): NotificationItem =>
    item.reply?.reviewId === reviewId
      ? { ...item, reply: { ...item.reply, threadMuted: isMuted } }
      : item;
  return { ...list, data: list.data.map(update) };
}

function patchCached(
  cached: CachedNotifications,
  reviewId: string,
  isMuted: boolean,
): CachedNotifications {
  if (typeof cached === 'number') return cached;
  if ('pages' in cached) {
    return {
      ...cached,
      pages: cached.pages.map((page) => withThreadMuted(page, reviewId, isMuted)),
    };
  }
  return withThreadMuted(cached, reviewId, isMuted);
}

function hasData(query: Query): boolean {
  return query.state.data !== undefined;
}

export async function patchNotificationThreadMute(
  queryClient: QueryClient,
  reviewId: string,
  isMuted: boolean,
): Promise<void> {
  const filters = { queryKey: NOTIFICATIONS_KEY, predicate: hasData };
  await interruptFetches(queryClient, filters);
  queryClient.setQueriesData<CachedNotifications>(filters, (cached) =>
    cached === undefined ? cached : patchCached(cached, reviewId, isMuted),
  );
}
