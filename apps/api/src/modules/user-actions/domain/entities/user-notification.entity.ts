import { SUBSCRIPTION_TRIGGER } from './user-subscription.entity';

export const NOTIFICATION_TRIGGER = {
  ...SUBSCRIPTION_TRIGGER,
  PERSON_NEW_WORK: 'person_new_work',
} as const;

export type NotificationTrigger = (typeof NOTIFICATION_TRIGGER)[keyof typeof NOTIFICATION_TRIGGER];

export const NOTIFICATION_RELEASE_KIND = {
  THEATRICAL: 'theatrical',
  DIGITAL: 'digital',
} as const;

export type NotificationReleaseKind =
  (typeof NOTIFICATION_RELEASE_KIND)[keyof typeof NOTIFICATION_RELEASE_KIND];

/**
 * Payload for notification events.
 */
export interface NotificationPayload {
  seasonNumber?: number;
  episodeKey?: string;
  airDate?: string;
  statusFrom?: string | null;
  statusTo?: string;
  releaseKind?: NotificationReleaseKind;
  releaseCountry?: string | null;
}

/**
 * Represents a notification event triggered by a subscription.
 * These are actual "things that happened" - new season released, etc.
 */
export interface UserNotification {
  id: string;
  userId: string;
  mediaItemId: string;
  subscriptionId: string | null;
  trigger: NotificationTrigger;
  payload: NotificationPayload | null;
  isRead: boolean;
  readAt: Date | null;
  createdAt: Date;
}
