import type { ReactionNotificationContext } from '../entities/review-reaction-notification.entity';
import { NOTIFICATION_TRIGGER } from '../entities/user-notification.entity';
import type { CreateNotificationData } from '../repositories/user-notification.repository.interface';

export function toReactionNotifications(
  context: ReactionNotificationContext,
  actorId: string,
): CreateNotificationData[] {
  if (context.ownerId === actorId || context.threadMuted || context.optedOut) return [];
  return [
    {
      userId: context.ownerId,
      mediaItemId: context.mediaItemId,
      subscriptionId: null,
      trigger: NOTIFICATION_TRIGGER.REVIEW_REACTION,
      payload: {
        reviewId: context.reviewId,
        ...(context.replyId ? { replyId: context.replyId } : {}),
        actorId,
      },
    },
  ];
}
