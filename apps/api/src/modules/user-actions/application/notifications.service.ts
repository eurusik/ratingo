import { Inject, Injectable, Logger } from '@nestjs/common';

import { DEFAULT_PAGE_SIZE } from '@/common/constants';

import { NOTIFICATION_PEOPLE_LIMIT } from '../domain/constants/person-work-notification.constants';
import {
  NOTIFICATION_TRIGGER,
  type NotificationPeople,
} from '../domain/entities/user-notification.entity';
import {
  reactionTargetId,
  toReactionNotificationView,
  type ReactionNotificationGroup,
} from '../domain/policies/reaction-notification-view.policy';
import {
  toReplyNotificationView,
  type ReplyThreadGroup,
} from '../domain/policies/reply-notification-view.policy';
import {
  type IPersonWorkNotificationRepository,
  PERSON_WORK_NOTIFICATION_REPOSITORY,
} from '../domain/repositories/person-work-notification.repository.interface';
import {
  type IUserNotificationRepository,
  USER_NOTIFICATION_REPOSITORY,
  type NotificationWithMedia,
  type CreateNotificationData,
} from '../domain/repositories/user-notification.repository.interface';

type PersonWorkNotification = NotificationWithMedia & { mediaItemId: string };

function isPersonWork(notification: NotificationWithMedia): notification is PersonWorkNotification {
  return (
    notification.trigger === NOTIFICATION_TRIGGER.PERSON_NEW_WORK &&
    notification.mediaItemId !== null
  );
}

const NO_REPLY_GROUP: ReplyThreadGroup = {
  actorIds: [],
  firstUnreadReplyId: null,
  threadMuted: false,
};

function reactionGroupOf(notification: NotificationWithMedia): ReactionNotificationGroup | null {
  const { trigger, payload, discussionGroup } = notification;
  if (trigger !== NOTIFICATION_TRIGGER.REVIEW_REACTION || !payload?.reviewId) return null;
  return {
    reviewId: payload.reviewId,
    replyId: payload.replyId ?? null,
    actorIds: discussionGroup?.actorIds ?? [],
    threadMuted: discussionGroup?.threadMuted ?? false,
  };
}

function noFollowedPeople(): NotificationPeople {
  return { people: [], total: 0 };
}

/**
 * Application service for notification use cases.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @Inject(USER_NOTIFICATION_REPOSITORY)
    private readonly notificationRepo: IUserNotificationRepository,
    @Inject(PERSON_WORK_NOTIFICATION_REPOSITORY)
    private readonly personWorkRepo: IPersonWorkNotificationRepository,
  ) {}

  /**
   * Lists notifications with media for a user.
   */
  async listWithMedia(
    userId: string,
    limit = DEFAULT_PAGE_SIZE,
    offset = 0,
    unread?: boolean,
  ): Promise<{
    data: NotificationWithMedia[];
    unreadCount: number;
    latestUnreadAt: Date | null;
    total: number;
    hasMore: boolean;
  }> {
    const [notifications, counts] = await Promise.all([
      this.notificationRepo.listWithMedia(userId, limit, offset, unread),
      this.notificationRepo.countGroups(userId),
    ]);
    const withPeople = await this.withFollowedPeople(userId, notifications);
    const withReplies = await this.withReplyViews(userId, withPeople);
    const data = await this.withReactionViews(withReplies);
    const total = unread === true ? counts.unread : counts.total;
    return {
      data,
      unreadCount: counts.unread,
      latestUnreadAt: counts.latestUnreadAt,
      total,
      hasMore: offset + data.length < total,
    };
  }

  private async withFollowedPeople(
    userId: string,
    notifications: NotificationWithMedia[],
  ): Promise<NotificationWithMedia[]> {
    const personWorkTitleIds = notifications
      .filter(isPersonWork)
      .map((notification) => notification.mediaItemId);
    if (personWorkTitleIds.length === 0) return notifications;

    const peopleByTitle = await this.personWorkRepo.findFollowedPeople(
      userId,
      personWorkTitleIds,
      NOTIFICATION_PEOPLE_LIMIT,
    );
    return notifications.map((notification) =>
      isPersonWork(notification)
        ? {
            ...notification,
            followedPeople: peopleByTitle.get(notification.mediaItemId) ?? noFollowedPeople(),
          }
        : notification,
    );
  }

  private async withReplyViews(
    userId: string,
    notifications: NotificationWithMedia[],
  ): Promise<NotificationWithMedia[]> {
    const replyIds = notifications.flatMap((notification) =>
      notification.trigger === NOTIFICATION_TRIGGER.REVIEW_REPLY && notification.payload?.replyId
        ? [notification.payload.replyId]
        : [],
    );
    if (replyIds.length === 0) return notifications;

    const sources = await this.notificationRepo.findReplySources(replyIds);
    return notifications.flatMap((notification) => {
      if (notification.trigger !== NOTIFICATION_TRIGGER.REVIEW_REPLY) return [notification];
      const source = sources.get(notification.payload?.replyId ?? '');
      if (!source) return [];
      return [
        {
          ...notification,
          reply: toReplyNotificationView(
            userId,
            source,
            notification.discussionGroup ?? NO_REPLY_GROUP,
          ),
        },
      ];
    });
  }

  private async withReactionViews(
    notifications: NotificationWithMedia[],
  ): Promise<NotificationWithMedia[]> {
    const groups = notifications.flatMap((notification) => reactionGroupOf(notification) ?? []);
    if (groups.length === 0) return notifications;

    const sources = await this.notificationRepo.findReactionSources(groups);
    return notifications.flatMap((notification) => {
      if (notification.trigger !== NOTIFICATION_TRIGGER.REVIEW_REACTION) return [notification];
      const group = reactionGroupOf(notification);
      const source = group && sources.get(reactionTargetId(group));
      if (!source) return [];
      return [{ ...notification, reaction: toReactionNotificationView(group, source) }];
    });
  }

  async getUnreadSummary(
    userId: string,
  ): Promise<{ unreadCount: number; latestUnreadAt: Date | null }> {
    const { unread, latestUnreadAt } = await this.notificationRepo.countGroups(userId);
    return { unreadCount: unread, latestUnreadAt };
  }

  /**
   * Marks a notification as read.
   */
  async markAsRead(notificationId: string, userId: string): Promise<boolean> {
    return this.notificationRepo.markAsRead(notificationId, userId);
  }

  /**
   * Marks all notifications as read.
   */
  async markAllAsRead(userId: string): Promise<number> {
    const count = await this.notificationRepo.markAllAsRead(userId);
    this.logger.log(`Marked ${count} notifications as read for user ${userId}`);
    return count;
  }

  /**
   * Creates notifications from subscription events.
   * Called by SubscriptionTriggerService when events are detected.
   */
  async createFromEvents(events: CreateNotificationData[]): Promise<number> {
    if (events.length === 0) return 0;
    const created = await this.notificationRepo.createMany(events);
    this.logger.log(`Created ${created} notifications from ${events.length} events`);
    return created;
  }
}
