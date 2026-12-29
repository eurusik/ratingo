'use client';

import type { NotificationItem } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { track } from '@/shared/lib';
import { MediaRow, RowStatus, type RowMenu } from '@/shared/ui';
import { discussionOf } from '../model/discussion';
import { notificationStatus } from '../model/notification-copy';
import { notificationTarget } from '../model/notification-target';
import { notificationTime } from '../model/notification-time';
import { DiscussionRow } from './discussion-row';
import { NotificationArt } from './notification-art';
import { UnreadDot } from './unread-dot';

interface NotificationRowProps {
  item: NotificationItem;
  now: number;
  onOpen: (item: NotificationItem) => void | Promise<void>;
  menu?: RowMenu;
}

export function NotificationRow({ item, now, onOpen, menu }: NotificationRowProps) {
  const { dict, locale } = useTranslation();
  const target = notificationTarget(item, dict);
  const open = () => {
    track('notification_open', { type: item.trigger });
    return onOpen(item);
  };

  const discussion = discussionOf(item, dict);
  if (discussion && menu) {
    return (
      <DiscussionRow item={item} discussion={discussion} now={now} onOpen={open} menu={menu} />
    );
  }

  return (
    <MediaRow
      href={target.href}
      onOpen={open}
      title={target.title}
      identity={`${target.kind} · ${notificationTime(item.createdAt, now, locale)}`}
      imageUrl={target.posterUrl}
      art={target.icon ? <NotificationArt icon={target.icon} /> : undefined}
      status={
        <RowStatus>
          {notificationStatus(item, dict, locale)}
          {item.isRead ? null : <span className="sr-only">, {dict.notifications.unreadItem}</span>}
        </RowStatus>
      }
      action={<UnreadDot isRead={item.isRead} />}
      menu={menu}
    />
  );
}
