import type { NotificationItem } from '@/shared/api';
import {
  IMPORT_REVIEW_ROUTE,
  MODERATION_ROUTE,
  mediaRoute,
  reviewThreadRoute,
} from '@/shared/config';
import type { Dictionary } from '@/shared/i18n';
import { importReviewTitle } from './notification-copy';

export interface NotificationTarget {
  href: string;
  title: string;
  kind: string;
  icon?: 'import' | 'moderation';
  posterUrl?: string;
}

function threadTarget({ reply, reaction }: NotificationItem) {
  if (reply) {
    return { reviewId: reply.reviewId, replyId: reply.firstUnreadReplyId ?? reply.replyId };
  }
  return reaction ? { reviewId: reaction.reviewId, replyId: reaction.replyId } : null;
}

export function notificationTarget(item: NotificationItem, dict: Dictionary): NotificationTarget {
  if (item.trigger === 'moderation') {
    const { appointed, identity } = dict.notifications.moderation;
    return { href: MODERATION_ROUTE, title: appointed, kind: identity, icon: 'moderation' };
  }
  const media = item.mediaSummary;
  if (!media) {
    return {
      href: IMPORT_REVIEW_ROUTE,
      title: importReviewTitle(item, dict),
      kind: dict.notifications.importReview.identity,
      icon: 'import',
    };
  }
  const thread = threadTarget(item);
  return {
    href: thread
      ? reviewThreadRoute(media.type, media.slug, thread)
      : mediaRoute(media.type, media.slug),
    title: media.title,
    kind: dict.media.type[media.type],
    posterUrl: media.poster?.small,
  };
}
