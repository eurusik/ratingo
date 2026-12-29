import { type MediaType } from '@/common/enums/media-type.enum';
import { type ImageData } from '@/common/types/media.types';

import {
  type NotificationPersonGroup,
  type PersonWorkKind,
} from '../constants/person-work-notification.constants';

import { SUBSCRIPTION_TRIGGER } from './user-subscription.entity';

export const NOTIFICATION_TRIGGER = {
  ...SUBSCRIPTION_TRIGGER,
  PERSON_NEW_WORK: 'person_new_work',
  IMPORT_REVIEW: 'import_review',
  REVIEW_REPLY: 'review_reply',
  REVIEW_REACTION: 'review_reaction',
  MODERATION: 'moderation',
} as const;

export type NotificationTrigger = (typeof NOTIFICATION_TRIGGER)[keyof typeof NOTIFICATION_TRIGGER];

export const NOTIFICATION_RELEASE_KIND = {
  THEATRICAL: 'theatrical',
  DIGITAL: 'digital',
} as const;

export const MODERATION_EVENT = { APPOINTED: 'appointed' } as const;

export type ModerationEvent = (typeof MODERATION_EVENT)[keyof typeof MODERATION_EVENT];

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
  workKind?: PersonWorkKind;
  importSource?: string;
  missingTitles?: number;
  showsWithoutProgress?: number;
  reviewId?: string;
  replyId?: string;
  actorId?: string;
  moderationEvent?: ModerationEvent;
}

export interface ImportReviewNotice {
  userId: string;
  source: string | null;
  missingTitles: number;
  showsWithoutProgress: number;
}

export interface PersonWorkTitle {
  mediaType: MediaType;
  titleTmdbId: number;
}

export interface NotificationPerson {
  tmdbId: number;
  name: string;
  slug: string;
  profile: ImageData | null;
  groups: NotificationPersonGroup[];
}

export interface NotificationPeople {
  people: NotificationPerson[];
  total: number;
}

/**
 * Represents a notification event triggered by a subscription.
 * These are actual "things that happened" - new season released, etc.
 */
export interface UserNotification {
  id: string;
  userId: string;
  mediaItemId: string | null;
  subscriptionId: string | null;
  trigger: NotificationTrigger;
  payload: NotificationPayload | null;
  isRead: boolean;
  readAt: Date | null;
  createdAt: Date;
}
