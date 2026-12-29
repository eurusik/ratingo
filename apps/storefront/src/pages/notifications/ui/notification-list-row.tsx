'use client';

import { MailOpen } from 'lucide-react';
import { NotificationRow, notificationTarget } from '@/entities/notification';
import { useThreadMuteItem } from '@/features/mute-thread';
import type { NotificationItem } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import type { RowMenu, RowMenuItem } from '@/shared/ui';

interface NotificationListRowProps {
  item: NotificationItem;
  now: number;
  onOpen: (item: NotificationItem) => void;
  onRead: (item: NotificationItem) => void;
}

export function NotificationListRow({ item, now, onOpen, onRead }: NotificationListRowProps) {
  const { dict } = useTranslation();
  const muteItemOf = useThreadMuteItem();
  const { title } = notificationTarget(item, dict);
  const markRead: RowMenuItem = {
    id: 'read',
    label: dict.notifications.markRead,
    swipeLabel: dict.notifications.read,
    icon: MailOpen,
    onAction: () => onRead(item),
  };
  const muteThread = muteItemOf(item);
  const items = [...(item.isRead ? [] : [markRead]), ...(muteThread ? [muteThread] : [])];
  const menu: RowMenu | undefined =
    items.length === 0
      ? undefined
      : {
          label: interpolate(dict.notifications.moreLabel, { title }),
          items,
          swipe: items,
          isPhoneOnly: muteThread === null,
        };

  return <NotificationRow item={item} now={now} onOpen={onOpen} menu={menu} />;
}
