import { type MediaType } from '@/common/enums/media-type.enum';
import { type ImageData } from '@/common/types/media.types';

import {
  type NotificationPayload,
  type NotificationPeople,
  type NotificationTrigger,
  type UserNotification,
} from '../entities/user-notification.entity';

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
export interface NotificationWithMedia extends UserNotification {
  mediaSummary: NotificationMediaSummary | null;
  followedPeople?: NotificationPeople;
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

  /**
   * Counts total notifications (optionally filtered by unread).
   */
  countTotal(userId: string, unread?: boolean): Promise<number>;

  /**
   * Counts unread notifications.
   */
  countUnread(userId: string): Promise<number>;

  /**
   * Marks notification as read.
   */
  markAsRead(notificationId: string, userId: string): Promise<boolean>;

  /**
   * Marks all notifications as read.
   */
  markAllAsRead(userId: string): Promise<number>;
}
