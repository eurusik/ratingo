import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { apiOnly, workerOnly } from '@/common/runtime/app-role';
import pushDeliveryConfig from '@/config/push-delivery.config';
import schedulerConfig from '@/config/scheduler.config';
import webPushConfig from '@/config/web-push.config';
import { DatabaseModule } from '@/database/database.module';

import { ImportReviewNotifier } from './application/import-review-notifier.service';
import { AutoResubscribeOnRestoreListener } from './application/listeners/auto-resubscribe-on-restore.listener';
import { AutoSubscribeOnPlanListener } from './application/listeners/auto-subscribe-on-plan.listener';
import { AutoUnsubscribeFromShowListener } from './application/listeners/auto-unsubscribe-from-show.listener';
import { AutoUnsubscribeOnUnplanListener } from './application/listeners/auto-unsubscribe-on-unplan.listener';
import { ModerationNotifier } from './application/moderation-notifier.service';
import { MovieReleaseNotificationsScheduler } from './application/movie-release-notifications.scheduler';
import { MovieReleaseNotifier } from './application/movie-release-notifier.service';
import { NotificationsService } from './application/notifications.service';
import { PersonWorkNotifier } from './application/person-work-notifier.service';
import { PersonWorkSweepScheduler } from './application/person-work-sweep.scheduler';
import { PushDeliveryScheduler } from './application/push/push-delivery.scheduler';
import { PushDeliveryService } from './application/push/push-delivery.service';
import { PushDevicesService } from './application/push/push-devices.service';
import { ReviewReactionNotifier } from './application/review-reaction-notifier.service';
import { ReviewReplyNotifier } from './application/review-reply-notifier.service';
import { SavedItemsService } from './application/saved-items.service';
import { SubscriptionTriggerService } from './application/subscription-trigger.service';
import { SubscriptionsService } from './application/subscriptions.service';
import { PushDeliveryWorker } from './application/workers/push-delivery.worker';
import { UserNotificationsWorker } from './application/workers/user-notifications.worker';
import { MOVIE_RELEASE_PORT } from './domain/ports/movie-release.port';
import { NOTIFIABLE_TITLE_PORT } from './domain/ports/notifiable-title.port';
import { REVIEW_REACTION_CONTEXT_PORT } from './domain/ports/review-reaction-context.port';
import { REVIEW_REPLY_CONTEXT_PORT } from './domain/ports/review-reply-context.port';
import { SHOW_STATE_PORT } from './domain/ports/show-state.port';
import { USER_PREFERENCE_PORT } from './domain/ports/user-preference.port';
import { PUSH_CANDIDATE_REPOSITORY } from './domain/push/push-candidate.repository.interface';
import { PUSH_DEVICE_REPOSITORY } from './domain/push/push-device.repository.interface';
import { PUSH_SENDER_PORT } from './domain/push/push-sender.port';
import { PERSON_WORK_NOTIFICATION_REPOSITORY } from './domain/repositories/person-work-notification.repository.interface';
import { USER_MEDIA_ACTION_REPOSITORY } from './domain/repositories/user-media-action.repository.interface';
import { USER_NOTIFICATION_REPOSITORY } from './domain/repositories/user-notification.repository.interface';
import { USER_SAVED_ITEM_REPOSITORY } from './domain/repositories/user-saved-item.repository.interface';
import { USER_SUBSCRIPTION_REPOSITORY } from './domain/repositories/user-subscription.repository.interface';
import { DrizzleMovieReleaseAdapter } from './infrastructure/adapters/drizzle-movie-release.adapter';
import { DrizzleNotifiableTitleAdapter } from './infrastructure/adapters/drizzle-notifiable-title.adapter';
import { DrizzleShowStateAdapter } from './infrastructure/adapters/drizzle-show-state.adapter';
import { DrizzleUserPreferenceAdapter } from './infrastructure/adapters/drizzle-user-preference.adapter';
import { DrizzlePushCandidateRepository } from './infrastructure/push/drizzle-push-candidate.repository';
import { DrizzlePushDeviceRepository } from './infrastructure/push/drizzle-push-device.repository';
import { WebPushSenderAdapter } from './infrastructure/push/web-push-sender.adapter';
import { AutoPlanSubscriptionsQuery } from './infrastructure/queries/auto-plan-subscriptions.query';
import { ClaimMovieReleasesQuery } from './infrastructure/queries/claim-movie-releases.query';
import { FollowedPeopleInTitlesQuery } from './infrastructure/queries/followed-people-in-titles.query';
import { NotificationsFeedQuery } from './infrastructure/queries/notifications-feed.query';
import { NotifyPersonWorkFollowersQuery } from './infrastructure/queries/notify-person-work-followers.query';
import { ReviewReactionContextQuery } from './infrastructure/queries/review-reaction-context.query';
import { ReviewReplyContextQuery } from './infrastructure/queries/review-reply-context.query';
import { TitlesWithUnclaimedPersonWorkQuery } from './infrastructure/queries/titles-with-unclaimed-person-work.query';
import { DrizzlePersonWorkNotificationRepository } from './infrastructure/repositories/drizzle-person-work-notification.repository';
import { DrizzleUserMediaActionRepository } from './infrastructure/repositories/drizzle-user-media-action.repository';
import { DrizzleUserNotificationRepository } from './infrastructure/repositories/drizzle-user-notification.repository';
import { DrizzleUserSavedItemRepository } from './infrastructure/repositories/drizzle-user-saved-item.repository';
import { DrizzleUserSubscriptionRepository } from './infrastructure/repositories/drizzle-user-subscription.repository';
import { NotificationsController } from './presentation/controllers/notifications.controller';
import { PushController } from './presentation/controllers/push.controller';
import { SavedItemsController } from './presentation/controllers/saved-items.controller';
import { SubscriptionsController } from './presentation/controllers/subscriptions.controller';
import {
  PUSH_DELIVERY_JOB_OPTIONS,
  PUSH_DELIVERY_QUEUE,
  USER_NOTIFICATIONS_JOB_OPTIONS,
  USER_NOTIFICATIONS_QUEUE,
} from './user-actions.constants';

/**
 * User Actions module - CTA Event Layer.
 *
 * Handles:
 * - Saved items (for_later, considering)
 * - Subscriptions (release, new_season, on_streaming notifications)
 * - Notifications (actual events triggered by subscriptions)
 * - Action event logging for analytics
 */
@Module({
  imports: [
    DatabaseModule,
    ConfigModule.forFeature(schedulerConfig),
    ConfigModule.forFeature(webPushConfig),
    ConfigModule.forFeature(pushDeliveryConfig),
    BullModule.registerQueue(
      {
        name: USER_NOTIFICATIONS_QUEUE,
        defaultJobOptions: USER_NOTIFICATIONS_JOB_OPTIONS,
      },
      {
        name: PUSH_DELIVERY_QUEUE,
        defaultJobOptions: PUSH_DELIVERY_JOB_OPTIONS,
      },
    ),
  ],
  providers: [
    NotificationsService,
    ImportReviewNotifier,
    ModerationNotifier,
    SavedItemsService,
    SubscriptionsService,
    SubscriptionTriggerService,
    MovieReleaseNotifier,
    ClaimMovieReleasesQuery,
    AutoPlanSubscriptionsQuery,
    PersonWorkNotifier,
    ReviewReplyNotifier,
    ReviewReactionNotifier,
    PushDevicesService,
    NotificationsFeedQuery,
    NotifyPersonWorkFollowersQuery,
    TitlesWithUnclaimedPersonWorkQuery,
    FollowedPeopleInTitlesQuery,
    ...workerOnly(
      UserNotificationsWorker,
      MovieReleaseNotificationsScheduler,
      PersonWorkSweepScheduler,
      PushDeliveryService,
      PushDeliveryScheduler,
      PushDeliveryWorker,
    ),
    AutoUnsubscribeFromShowListener,
    AutoResubscribeOnRestoreListener,
    AutoSubscribeOnPlanListener,
    AutoUnsubscribeOnUnplanListener,
    {
      provide: USER_MEDIA_ACTION_REPOSITORY,
      useClass: DrizzleUserMediaActionRepository,
    },
    {
      provide: USER_NOTIFICATION_REPOSITORY,
      useClass: DrizzleUserNotificationRepository,
    },
    {
      provide: PERSON_WORK_NOTIFICATION_REPOSITORY,
      useClass: DrizzlePersonWorkNotificationRepository,
    },
    {
      provide: USER_SAVED_ITEM_REPOSITORY,
      useClass: DrizzleUserSavedItemRepository,
    },
    {
      provide: USER_SUBSCRIPTION_REPOSITORY,
      useClass: DrizzleUserSubscriptionRepository,
    },
    {
      provide: SHOW_STATE_PORT,
      useClass: DrizzleShowStateAdapter,
    },
    {
      provide: MOVIE_RELEASE_PORT,
      useClass: DrizzleMovieReleaseAdapter,
    },
    {
      provide: NOTIFIABLE_TITLE_PORT,
      useClass: DrizzleNotifiableTitleAdapter,
    },
    {
      provide: REVIEW_REPLY_CONTEXT_PORT,
      useClass: ReviewReplyContextQuery,
    },
    {
      provide: REVIEW_REACTION_CONTEXT_PORT,
      useClass: ReviewReactionContextQuery,
    },
    {
      provide: USER_PREFERENCE_PORT,
      useClass: DrizzleUserPreferenceAdapter,
    },
    {
      provide: PUSH_DEVICE_REPOSITORY,
      useClass: DrizzlePushDeviceRepository,
    },
    {
      provide: PUSH_CANDIDATE_REPOSITORY,
      useClass: DrizzlePushCandidateRepository,
    },
    {
      provide: PUSH_SENDER_PORT,
      useClass: WebPushSenderAdapter,
    },
  ],
  controllers: apiOnly(
    NotificationsController,
    PushController,
    SavedItemsController,
    SubscriptionsController,
  ),
  exports: [
    NotificationsService,
    ImportReviewNotifier,
    ModerationNotifier,
    SavedItemsService,
    SubscriptionsService,
    SubscriptionTriggerService,
    USER_SUBSCRIPTION_REPOSITORY,
  ],
})
export class UserActionsModule {}
