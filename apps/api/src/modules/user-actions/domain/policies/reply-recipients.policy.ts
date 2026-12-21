import { MS_PER_DAY } from '@/common/constants';

import type { ReplyNotificationContext } from '../entities/review-reply-notification.entity';
import { NOTIFICATION_TRIGGER } from '../entities/user-notification.entity';
import type { CreateNotificationData } from '../repositories/user-notification.repository.interface';

export function replyRecipients(context: ReplyNotificationContext): string[] {
  const candidates = [context.reviewAuthorId, context.answeredAuthorId].filter(
    (id): id is string => id !== null,
  );
  const blocked = new Set([context.actorId, ...context.mutedUserIds, ...context.optedOutUserIds]);
  return [...new Set(candidates)].filter((id) => !blocked.has(id));
}

export function toReplyNotifications(
  context: ReplyNotificationContext,
  readAt: Date | null,
): CreateNotificationData[] {
  return replyRecipients(context).map((userId) => ({
    userId,
    mediaItemId: context.mediaItemId,
    subscriptionId: null,
    trigger: NOTIFICATION_TRIGGER.REVIEW_REPLY,
    payload: { reviewId: context.reviewId, replyId: context.replyId },
    createdAt: context.repliedAt,
    readAt,
  }));
}

export function backfillReadAt(repliedAt: Date, now: Date, unreadDays: number): Date | null {
  return now.getTime() - repliedAt.getTime() > unreadDays * MS_PER_DAY ? now : null;
}

export function backfillStartMs(now: Date, sinceDays: number): number {
  return now.getTime() - sinceDays * MS_PER_DAY;
}
