'use client';

import type { NotificationItem } from '@/shared/api';
import { mediaRoute } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { track } from '@/shared/lib';
import { MediaRow, RowStatus, type RowMenu } from '@/shared/ui';
import { notificationStatus } from '../model/notification-copy';
import { notificationTime } from '../model/notification-time';

interface NotificationRowProps {
  item: NotificationItem;
  now: number;
  onOpen: (item: NotificationItem) => void;
  menu?: RowMenu;
}

export function NotificationRow({ item, now, onOpen, menu }: NotificationRowProps) {
  const { dict, locale } = useTranslation();
  const media = item.mediaSummary;

  return (
    <MediaRow
      href={mediaRoute(media.type, media.slug)}
      onOpen={() => {
        track('notification_open', { type: item.trigger });
        onOpen(item);
      }}
      title={media.title}
      identity={`${dict.media.type[media.type]} · ${notificationTime(item.createdAt, now, locale)}`}
      imageUrl={media.poster?.small}
      status={
        <RowStatus tone={item.isRead ? 'default' : 'new'}>
          {notificationStatus(item, dict, locale)}
          {item.isRead ? null : <span className="sr-only">, {dict.notifications.unreadItem}</span>}
        </RowStatus>
      }
      menu={menu}
    />
  );
}
