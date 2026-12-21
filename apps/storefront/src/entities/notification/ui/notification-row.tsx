'use client';

import type { NotificationItem } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { track } from '@/shared/lib';
import { MediaRow, RowStatus, type RowMenu } from '@/shared/ui';
import { notificationStatus } from '../model/notification-copy';
import { notificationTarget } from '../model/notification-target';
import { notificationTime } from '../model/notification-time';
import { ImportReviewArt } from './import-review-art';

const IMPORT_REVIEW_ART = <ImportReviewArt />;

interface NotificationRowProps {
  item: NotificationItem;
  now: number;
  onOpen: (item: NotificationItem) => void;
  menu?: RowMenu;
}

export function NotificationRow({ item, now, onOpen, menu }: NotificationRowProps) {
  const { dict, locale } = useTranslation();
  const target = notificationTarget(item, dict);

  return (
    <MediaRow
      href={target.href}
      onOpen={() => {
        track('notification_open', { type: item.trigger });
        onOpen(item);
      }}
      title={target.title}
      identity={`${target.kind} · ${notificationTime(item.createdAt, now, locale)}`}
      imageUrl={target.posterUrl}
      art={target.isImportReview ? IMPORT_REVIEW_ART : undefined}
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
