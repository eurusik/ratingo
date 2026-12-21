import { type MediaType } from '@/common/enums/media-type.enum';
import { type ImageData } from '@/common/types/media.types';

import { type NotificationReleaseKind } from '../entities/user-notification.entity';
import {
  type SUBSCRIPTION_TRIGGER,
  type UserSubscription,
  type SubscriptionTrigger,
} from '../entities/user-subscription.entity';

/**
 * Injection token for user subscription repository.
 */
export const USER_SUBSCRIPTION_REPOSITORY = Symbol('USER_SUBSCRIPTION_REPOSITORY');

/**
 * Payload for upserting a subscription.
 */
export interface UpsertSubscriptionData {
  userId: string;
  mediaItemId: string;
  trigger: SubscriptionTrigger;
  channel?: string;
  /** Initial dedup marker for new_season trigger. */
  lastNotifiedSeasonNumber?: number | null;
  /** Initial dedup marker for new_episode trigger. */
  lastNotifiedEpisodeKey?: string | null;
  knownPremiereDate?: Date | null;
}

/**
 * Subscription with media summary for list display.
 */
export interface SubscriptionWithMedia extends UserSubscription {
  mediaSummary: {
    id: string;
    type: MediaType;
    title: string;
    slug: string;
    poster: ImageData | null;
    releaseDate?: Date | null;
  };
}

/**
 * Subscription identified by atomic dedup UPDATE (returned from notify methods).
 */
export interface NotifiedSubscription {
  id: string;
  userId: string;
  mediaItemId: string;
}

export interface AutoPlanActivation {
  userId: string;
  mediaItemId: string;
  trigger: SubscriptionTrigger;
  knownPremiereDate?: Date | null;
}

export type MovieReleaseTrigger =
  typeof SUBSCRIPTION_TRIGGER.RELEASE | typeof SUBSCRIPTION_TRIGGER.ON_STREAMING;

export interface ReleaseDayWindow {
  from: Date;
  toExclusive: Date;
}

export interface MovieReleaseNotice {
  releasedOn: Date;
  kind: NotificationReleaseKind;
  country: string | null;
}

export interface ClaimedMovieRelease extends NotifiedSubscription {
  release: MovieReleaseNotice;
}

/**
 * Repository contract for user subscription operations.
 */
export interface IUserSubscriptionRepository {
  /**
   * Upserts a subscription (activates if exists).
   *
   * @param {UpsertSubscriptionData} data - Upsert payload
   * @returns {Promise<UserSubscription>} Persisted subscription
   */
  upsert(data: UpsertSubscriptionData): Promise<UserSubscription>;

  /**
   * Deactivates a subscription.
   *
   * @param {string} userId - User identifier
   * @param {string} mediaItemId - Media item identifier
   * @param {SubscriptionTrigger} trigger - Trigger type
   * @returns {Promise<boolean>} True if deactivated
   */
  deactivate(userId: string, mediaItemId: string, trigger: SubscriptionTrigger): Promise<boolean>;

  /**
   * Finds an active subscription.
   *
   * @param {string} userId - User identifier
   * @param {string} mediaItemId - Media item identifier
   * @param {SubscriptionTrigger} trigger - Trigger type
   * @returns {Promise<UserSubscription | null>} Subscription or null
   */
  findOne(
    userId: string,
    mediaItemId: string,
    trigger: SubscriptionTrigger,
  ): Promise<UserSubscription | null>;

  /**
   * Gets active triggers for a media item.
   *
   * @param {string} userId - User identifier
   * @param {string} mediaItemId - Media item identifier
   * @returns {Promise<SubscriptionTrigger[]>} Active triggers
   */
  findActiveTriggersForMedia(userId: string, mediaItemId: string): Promise<SubscriptionTrigger[]>;

  findTriggersClosedToAutoPlan(userId: string, mediaItemId: string): Promise<SubscriptionTrigger[]>;

  deactivateAbandonedAutoPlan(userId: string, mediaItemId: string): Promise<SubscriptionTrigger[]>;

  activateAutoPlan(data: AutoPlanActivation): Promise<boolean>;

  /**
   * Lists active subscriptions with media summary.
   *
   * @param {string} userId - User identifier
   * @param {number} limit - Page size
   * @param {number} offset - Offset
   * @param {string} search - Optional title search
   * @returns {Promise<SubscriptionWithMedia[]>} Subscriptions with media
   */
  listActiveWithMedia(
    userId: string,
    limit?: number,
    offset?: number,
    search?: string,
  ): Promise<SubscriptionWithMedia[]>;

  /**
   * Counts active subscriptions.
   *
   * @param {string} userId - User identifier
   * @param {string} search - Optional title search
   * @returns {Promise<number>} Count
   */
  countActive(userId: string, search?: string): Promise<number>;

  /**
   * Marks subscription as notified.
   *
   * @param {string} subscriptionId - Subscription identifier
   * @returns {Promise<void>}
   */
  markNotified(subscriptionId: string): Promise<void>;

  /**
   * Finds TMDB IDs of shows that need tracking (have active subscriptions).
   * Filters: active subscription, show type, not ended/canceled, valid tmdbId.
   *
   * @returns {Promise<number[]>} Array of TMDB IDs
   */
  findTrackedShowTmdbIds(): Promise<number[]>;

  /**
   * Atomically updates dedup marker and returns subscriptions to notify.
   * Only updates rows where the episode key differs (or is null).
   */
  atomicNotifyNewEpisode(mediaItemId: string, episodeKey: string): Promise<NotifiedSubscription[]>;

  /**
   * Atomically updates dedup marker and returns subscriptions to notify.
   * Only updates rows where the season number is lower (or null).
   */
  atomicNotifyNewSeason(mediaItemId: string, seasonNumber: number): Promise<NotifiedSubscription[]>;

  claimPremieres(mediaItemId: string): Promise<NotifiedSubscription[]>;

  claimPremiereDateAnnouncements(
    mediaItemId: string,
    premiereDate: Date,
  ): Promise<NotifiedSubscription[]>;

  /**
   * Deactivates all new_season/new_episode subscriptions for a show
   * that has ended or been canceled.
   */
  deactivateForEndedShow(mediaItemId: string): Promise<number>;

  claimMovieReleases(
    trigger: MovieReleaseTrigger,
    window: ReleaseDayWindow,
  ): Promise<ClaimedMovieRelease[]>;

  releaseClaims(subscriptionIds: string[]): Promise<void>;
}
