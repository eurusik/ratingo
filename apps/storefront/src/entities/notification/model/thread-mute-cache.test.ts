import { QueryClient } from '@tanstack/react-query';
import type { NotificationItem } from '@/shared/api';
import {
  UNREAD_COUNT_KEY,
  latestNotificationsKey,
  notificationPagesKey,
} from './notification-keys';
import { patchNotificationThreadMute } from './thread-mute-cache';

const SUMMARY = { unreadCount: 2, latestUnreadAt: '2026-12-22T07:00:00.000Z' };

function replyTo(reviewId: string): NotificationItem {
  return { id: `reply-${reviewId}`, reply: { reviewId, threadMuted: false } } as NotificationItem;
}

describe('patchNotificationThreadMute', () => {
  it('mutes the thread in every loaded list and leaves the unread count alone', async () => {
    const queryClient = new QueryClient();
    const list = { data: [replyTo('r1'), replyTo('r2')] };
    queryClient.setQueryData(UNREAD_COUNT_KEY, SUMMARY);
    queryClient.setQueryData(latestNotificationsKey(5), list);
    queryClient.setQueryData(notificationPagesKey('all'), { pages: [list], pageParams: [0] });

    await patchNotificationThreadMute(queryClient, 'r1', true);

    const muted = [
      { ...replyTo('r1'), reply: { reviewId: 'r1', threadMuted: true } },
      replyTo('r2'),
    ];
    expect(queryClient.getQueryData(latestNotificationsKey(5))).toEqual({ data: muted });
    expect(queryClient.getQueryData(notificationPagesKey('all'))).toMatchObject({
      pages: [{ data: muted }],
    });
    expect(queryClient.getQueryData(UNREAD_COUNT_KEY)).toEqual(SUMMARY);
  });
});
