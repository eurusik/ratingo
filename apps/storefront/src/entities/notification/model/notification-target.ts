import type { NotificationItem } from '@/shared/api';
import { IMPORT_REVIEW_ROUTE, mediaRoute, reviewThreadRoute } from '@/shared/config';
import type { Dictionary } from '@/shared/i18n';
import { importReviewTitle } from './notification-copy';

export interface NotificationTarget {
  href: string;
  title: string;
  kind: string;
  isImportReview: boolean;
  posterUrl?: string;
}

export function notificationTarget(item: NotificationItem, dict: Dictionary): NotificationTarget {
  const media = item.mediaSummary;
  if (!media) {
    return {
      href: IMPORT_REVIEW_ROUTE,
      title: importReviewTitle(item, dict),
      kind: dict.notifications.importReview.identity,
      isImportReview: true,
    };
  }
  const { reply } = item;
  return {
    href: reply
      ? reviewThreadRoute(media.type, media.slug, {
          reviewId: reply.reviewId,
          replyId: reply.firstUnreadReplyId ?? reply.replyId,
        })
      : mediaRoute(media.type, media.slug),
    title: media.title,
    kind: dict.media.type[media.type],
    isImportReview: false,
    posterUrl: media.poster?.small,
  };
}
