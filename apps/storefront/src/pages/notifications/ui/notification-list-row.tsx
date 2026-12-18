'use client';

import { MailOpen } from 'lucide-react';
import { NotificationRow, notificationTarget } from '@/entities/notification';
import type { NotificationItem } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import type { RowMenu, RowMenuItem } from '@/shared/ui';

interface NotificationListRowProps {
  item: NotificationItem;
  now: number;
  onRead: (item: NotificationItem) => void;
}

export function NotificationListRow({ item, now, onRead }: NotificationListRowProps) {
  const { dict } = useTranslation();
  const { title } = notificationTarget(item, dict);
  const markRead: RowMenuItem = {
    id: 'read',
    label: dict.notifications.markRead,
    swipeLabel: dict.notifications.read,
    icon: MailOpen,
    onAction: () => onRead(item),
  };
  const menu: RowMenu | undefined = item.isRead
    ? undefined
    : {
        label: interpolate(dict.notifications.moreLabel, { title }),
        items: [markRead],
        swipe: [markRead],
        isPhoneOnly: true,
      };

  return <NotificationRow item={item} now={now} onOpen={onRead} menu={menu} />;
}
