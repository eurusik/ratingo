import { Inject, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { ShowStatus } from '@/common/enums/show-status.enum';
import { errorMessage } from '@/common/utils/error.utils';
import type { ShowSyncDiff } from '@/modules/ingestion/public';

import { SHOW_EVENTS } from '../domain/constants/events.constants';
import { SPECIALS_SEASON_NUMBER } from '../domain/constants/subscription.constants';
import {
  SUBSCRIPTION_TRIGGER,
  type SubscriptionTrigger,
} from '../domain/entities/user-subscription.entity';
import { type IShowStatePort, SHOW_STATE_PORT } from '../domain/ports/show-state.port';
import {
  type IUserNotificationRepository,
  USER_NOTIFICATION_REPOSITORY,
} from '../domain/repositories/user-notification.repository.interface';
import {
  type IUserSubscriptionRepository,
  type NotifiedSubscription,
  USER_SUBSCRIPTION_REPOSITORY,
} from '../domain/repositories/user-subscription.repository.interface';

export interface SubscriptionNotificationEvent {
  subscriptionId: string;
  userId: string;
  mediaItemId: string;
  trigger: string;
  payload: {
    tmdbId: number;
    episodeKey?: string;
    seasonNumber?: number;
    airDate?: string;
    statusFrom?: string | null;
    statusTo?: string;
  };
}

function toNotificationEvents(
  subscriptions: NotifiedSubscription[],
  trigger: SubscriptionTrigger,
  payload: SubscriptionNotificationEvent['payload'],
): SubscriptionNotificationEvent[] {
  return subscriptions.map((sub) => ({
    subscriptionId: sub.id,
    userId: sub.userId,
    mediaItemId: sub.mediaItemId,
    trigger,
    payload,
  }));
}

@Injectable()
export class SubscriptionTriggerService {
  private readonly logger = new Logger(SubscriptionTriggerService.name);

  constructor(
    @Inject(USER_SUBSCRIPTION_REPOSITORY)
    private readonly subscriptionRepo: IUserSubscriptionRepository,
    @Inject(USER_NOTIFICATION_REPOSITORY)
    private readonly notificationRepo: IUserNotificationRepository,
    @Inject(SHOW_STATE_PORT)
    private readonly showState: IShowStatePort,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async handleShowDiff(diff: ShowSyncDiff): Promise<SubscriptionNotificationEvent[]> {
    if (!diff.hasChanges) {
      return [];
    }

    const releaseEvents: SubscriptionNotificationEvent[] = [];

    if (diff.changes.newEpisode) {
      releaseEvents.push(...(await this.handleNewEpisode(diff)));
      releaseEvents.push(...(await this.handlePremiere(diff)));
    }

    if (diff.changes.newSeason) {
      releaseEvents.push(...(await this.handleNewSeason(diff)));
    }

    const events = await this.withoutStartedRelease(diff, releaseEvents);

    if (diff.changes.upcomingPremiere) {
      events.push(...(await this.handleUpcomingPremiere(diff)));
    }

    if (diff.changes.statusChanged) {
      await this.handleStatusChanged(diff);
    }

    if (events.length > 0) {
      await this.persistNotifications(events);
    }

    const summary = `Processed diff for show ${diff.tmdbId}: ${events.length} notifications generated`;
    if (events.length > 0) {
      this.logger.log(summary);
    } else {
      this.logger.debug(summary);
    }

    return events;
  }

  private async withoutStartedRelease(
    diff: ShowSyncDiff,
    events: SubscriptionNotificationEvent[],
  ): Promise<SubscriptionNotificationEvent[]> {
    const { newEpisode } = diff.changes;
    if (!newEpisode || events.length === 0) return events;

    try {
      const started = new Set(
        await this.showState.findUsersWhoStartedRelease({
          mediaItemId: diff.mediaItemId,
          season: newEpisode.season,
          episode: newEpisode.episode,
          userIds: [...new Set(events.map(({ userId }) => userId))],
        }),
      );
      return events.filter(({ userId }) => !started.has(userId));
    } catch (error) {
      this.logger.warn({
        message: 'subscriptions.started_release_check.failed',
        tmdbId: diff.tmdbId,
        reason: errorMessage(error),
      });
      return events;
    }
  }

  /**
   * Persists notifications for subscriptions whose dedup markers were ALREADY advanced
   * by atomicNotify* (a separate UPDATE ... RETURNING).
   *
   * Ideally marker advance + insert would share one DB transaction, but user-actions has
   * no transaction abstraction (the only one lives in catalog's domain and cross-module
   * imports are barrel-only), so failures are logged and RETHROWN: the caller/job sees the
   * failure instead of the notifications silently disappearing.
   */
  private async persistNotifications(events: SubscriptionNotificationEvent[]): Promise<void> {
    try {
      const notificationData = events.map((event) => ({
        userId: event.userId,
        mediaItemId: event.mediaItemId,
        subscriptionId: event.subscriptionId,
        trigger: event.trigger as SubscriptionTrigger,
        payload: {
          seasonNumber: event.payload.seasonNumber,
          episodeKey: event.payload.episodeKey,
          airDate: event.payload.airDate,
        },
      }));

      const created = await this.notificationRepo.createMany(notificationData);
      this.logger.log(`Persisted ${created} notifications to database`);
    } catch (error) {
      const msg = errorMessage(error);
      this.logger.error(
        `Failed to persist ${events.length} notifications (dedup markers already advanced): ${msg}`,
      );
      throw error;
    }
  }

  private async handleNewEpisode(diff: ShowSyncDiff): Promise<SubscriptionNotificationEvent[]> {
    const { newEpisode } = diff.changes;
    if (!newEpisode) return [];

    const updated = await this.subscriptionRepo.atomicNotifyNewEpisode(
      diff.mediaItemId,
      newEpisode.key,
    );

    const events: SubscriptionNotificationEvent[] = updated.map((sub) => ({
      subscriptionId: sub.id,
      userId: sub.userId,
      mediaItemId: sub.mediaItemId,
      trigger: SUBSCRIPTION_TRIGGER.NEW_EPISODE,
      payload: {
        tmdbId: diff.tmdbId,
        episodeKey: newEpisode.key,
        airDate: newEpisode.airDate,
      },
    }));

    if (events.length > 0) {
      this.logger.log(`New episode ${newEpisode.key}: ${events.length} subscriptions notified`);
    }

    // Emit whenever the sync diff reports a new episode — independent of subscribers.
    // caught_up users may have no (or an inactive) subscription (e.g. unsubscribed, or
    // dropped→restored) and must still move back to watching. The listener is an idempotent
    // bulk UPDATE of caught_up rows and is a no-op when nobody matches.
    this.eventEmitter.emit(SHOW_EVENTS.NEW_EPISODE, { mediaItemId: diff.mediaItemId });

    return events;
  }

  private async handlePremiere(diff: ShowSyncDiff): Promise<SubscriptionNotificationEvent[]> {
    const { newEpisode } = diff.changes;
    if (!newEpisode || newEpisode.season <= SPECIALS_SEASON_NUMBER) return [];

    const claimed = await this.subscriptionRepo.claimPremieres(diff.mediaItemId);
    if (claimed.length > 0) {
      this.logger.log(`Premiere of show ${diff.tmdbId}: ${claimed.length} subscriptions notified`);
    }
    return toNotificationEvents(claimed, SUBSCRIPTION_TRIGGER.PREMIERE, {
      tmdbId: diff.tmdbId,
      episodeKey: newEpisode.key,
      airDate: newEpisode.airDate,
    });
  }

  private async handleUpcomingPremiere(
    diff: ShowSyncDiff,
  ): Promise<SubscriptionNotificationEvent[]> {
    const { upcomingPremiere } = diff.changes;
    if (!upcomingPremiere) return [];

    const told = await this.subscriptionRepo.claimPremiereDateAnnouncements(
      diff.mediaItemId,
      new Date(upcomingPremiere.airDate),
    );
    if (told.length > 0) {
      this.logger.log(
        `Premiere date of show ${diff.tmdbId} announced: ${told.length} subscriptions notified`,
      );
    }
    return toNotificationEvents(told, SUBSCRIPTION_TRIGGER.STATUS_CHANGED, {
      tmdbId: diff.tmdbId,
      airDate: upcomingPremiere.airDate,
    });
  }

  private async handleNewSeason(diff: ShowSyncDiff): Promise<SubscriptionNotificationEvent[]> {
    const { newSeason } = diff.changes;
    if (!newSeason) return [];

    const updated = await this.subscriptionRepo.atomicNotifyNewSeason(
      diff.mediaItemId,
      newSeason.seasonNumber,
    );

    const events: SubscriptionNotificationEvent[] = updated.map((sub) => ({
      subscriptionId: sub.id,
      userId: sub.userId,
      mediaItemId: sub.mediaItemId,
      trigger: SUBSCRIPTION_TRIGGER.NEW_SEASON,
      payload: {
        tmdbId: diff.tmdbId,
        seasonNumber: newSeason.seasonNumber,
        airDate: newSeason.airDate,
      },
    }));

    if (events.length > 0) {
      this.logger.log(
        `New season ${newSeason.seasonNumber}: ${events.length} subscriptions notified`,
      );
    }

    return events;
  }

  private async handleStatusChanged(diff: ShowSyncDiff): Promise<void> {
    const { statusChanged } = diff.changes;
    if (!statusChanged) return;

    const isTerminal =
      statusChanged.to === ShowStatus.ENDED || statusChanged.to === ShowStatus.CANCELED;

    if (isTerminal) {
      const count = await this.subscriptionRepo.deactivateForEndedShow(diff.mediaItemId);
      this.logger.log(
        `Deactivated ${count} subscriptions for show ${diff.tmdbId} (status: ${statusChanged.to})`,
      );
    }
  }
}
