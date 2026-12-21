import type { InfiniteData, QueryClient } from '@tanstack/react-query';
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

export function patchNotificationThreadMute(
  queryClient: QueryClient,
  reviewId: string,
  isMuted: boolean,
): void {
  queryClient.setQueriesData<CachedNotifications>({ queryKey: NOTIFICATIONS_KEY }, (cached) =>
    cached === undefined ? cached : patchCached(cached, reviewId, isMuted),
  );
}
