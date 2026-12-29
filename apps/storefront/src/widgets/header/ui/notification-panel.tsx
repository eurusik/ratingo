'use client';

import { Button, Popover, buttonVariants } from '@heroui/react';
import {
  NotificationRow,
  NotificationRowsSkeleton,
  useLatestNotifications,
  useMarkNotificationRead,
  useNotificationCenter,
  useReadAllNotifications,
} from '@/entities/notification';
import { useThreadMuteItem } from '@/features/mute-thread';
import { PushOfferLine } from '@/features/turn-on-push';
import type { NotificationItem } from '@/shared/api';
import { NOTIFICATIONS_ROUTE } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import { useClientNow } from '@/shared/lib';
import { ForwardLink, type RowMenu } from '@/shared/ui';

const SKELETON_ROWS = 3;

interface NotificationPanelProps {
  unreadCount: number;
  onNavigate: () => void;
}

export function NotificationPanel({ unreadCount, onNavigate }: NotificationPanelProps) {
  const { dict } = useTranslation();
  const now = useClientNow();
  const { data, isPending, isError } = useLatestNotifications();
  const markRead = useMarkNotificationRead();
  const readAll = useReadAllNotifications();
  const muteItemOf = useThreadMuteItem();
  const items = data?.data ?? [];
  useNotificationCenter(isError ? undefined : data);

  const menuOf = (item: NotificationItem): RowMenu | undefined => {
    const muteThread = muteItemOf(item);
    if (!muteThread || !item.mediaSummary) return undefined;
    const { title } = item.mediaSummary;
    return {
      label: interpolate(dict.notifications.moreLabel, { title }),
      items: [muteThread],
    };
  };

  const open = (item: NotificationItem) => {
    void markRead(item);
    onNavigate();
  };

  const renderBody = () => {
    if (isPending) {
      return <NotificationRowsSkeleton rows={SKELETON_ROWS} />;
    }
    if (isError || items.length === 0) {
      return (
        <p role="status" className="px-2 py-6 text-center text-sm text-muted">
          {isError ? dict.notifications.failed : dict.notifications.empty}
        </p>
      );
    }
    return (
      <ul
        aria-label={dict.notifications.title}
        className="flex flex-col [--swipeable-row-surface:transparent]"
      >
        {items.map((item) => (
          <li key={item.id}>
            <NotificationRow item={item} now={now} onOpen={open} menu={menuOf(item)} />
          </li>
        ))}
      </ul>
    );
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-tap items-center gap-2">
        <Popover.Heading className="flex-1 text-base font-bold">
          {dict.notifications.title}
        </Popover.Heading>
        {data && data.data.length > 0 ? (
          <Button
            isDisabled={unreadCount === 0}
            size="sm"
            variant="ghost"
            className="text-accent"
            onPress={readAll}
          >
            {dict.notifications.markAllRead}
          </Button>
        ) : null}
      </div>
      <PushOfferLine />
      {renderBody()}
      <ForwardLink
        href={NOTIFICATIONS_ROUTE}
        onClick={onNavigate}
        className={buttonVariants({ variant: 'secondary', fullWidth: true })}
      >
        {dict.notifications.viewAll}
      </ForwardLink>
    </div>
  );
}
