import { type MediaType } from '@/common/enums/media-type.enum';
import { type ImageData } from '@/common/types/media.types';

import {
  type NotificationPayload,
  type NotificationPeople,
  type NotificationTrigger,
  type UserNotification,
} from '../entities/user-notification.entity';
import type {
  ReactionNotificationGroup,
  ReactionNotificationSource,
  ReactionNotificationView,
} from '../policies/reaction-notification-view.policy';
import type {
  ReplyNotificationSource,
  ReplyNotificationView,
} from '../policies/reply-notification-view.policy';

/**
 * Injection token for user notification repository.
 */
export const USER_NOTIFICATION_REPOSITORY = Symbol('USER_NOTIFICATION_REPOSITORY');

/**
 * Payload for creating a notification.
 */
export interface CreateNotificationData {
  userId: string;
  mediaItemId: string | null;
  subscriptionId: string | null;
  trigger: NotificationTrigger;
  payload?: NotificationPayload | null;
  createdAt?: Date;
  readAt?: Date | null;
}

interface NotificationMediaSummary {
  id: string;
  type: MediaType;
  title: string;
  slug: string;
  poster: ImageData | null;
}

/**
 * Notification with media summary for list display.
 */
interface NotificationDiscussionGroup {
  actorIds: string[];
  firstUnreadReplyId: string | null;
  threadMuted: boolean;
}

export interface NotificationCounts {
  total: number;
  unread: number;
  latestUnreadAt: Date | null;
}

export interface NotificationWithMedia extends UserNotification {
  mediaSummary: NotificationMediaSummary | null;
  followedPeople?: NotificationPeople;
  discussionGroup?: NotificationDiscussionGroup;
  reply?: ReplyNotificationView;
  reaction?: ReactionNotificationView;
}

/**
 * Repository contract for user notification operations.
 */
export interface IUserNotificationRepository {
  /**
   * Creates a notification. Ignores duplicates (same user/media/trigger/payload).
   */
  create(data: CreateNotificationData): Promise<UserNotification | null>;

  /**
   * Creates multiple notifications in bulk.
   */
  createMany(data: CreateNotificationData[]): Promise<number>;

  /**
   * Lists notifications with media summary.
   */
  listWithMedia(
    userId: string,
    limit?: number,
    offset?: number,
    unread?: boolean,
  ): Promise<NotificationWithMedia[]>;

  countGroups(userId: string): Promise<NotificationCounts>;

  /**
   * Marks notification as read.
   */
  markAsRead(notificationId: string, userId: string): Promise<boolean>;

  findReplySources(replyIds: string[]): Promise<Map<string, ReplyNotificationSource>>;

  findReactionSources(
    groups: ReactionNotificationGroup[],
  ): Promise<Map<string, ReactionNotificationSource>>;

  /**
   * Marks all notifications as read.
   */
  markAllAsRead(userId: string): Promise<number>;
}
