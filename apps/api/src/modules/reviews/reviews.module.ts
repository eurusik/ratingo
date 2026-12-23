import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { DatabaseModule } from '@/database/database.module';
import { USER_NOTIFICATIONS_QUEUE } from '@/modules/shared/contracts';

import { UserMediaModule } from '../user-media/user-media.module';

import { UserMediaRatingChangedListener } from './application/listeners/user-media-rating-changed.listener';
import { ReviewReactionsService } from './application/review-reactions.service';
import { ReviewRepliesService } from './application/review-replies.service';
import { ReviewReportsService } from './application/review-reports.service';
import { ReviewThreadMutesService } from './application/review-thread-mutes.service';
import { ReviewViewsService } from './application/review-views.service';
import { ReviewVotesService } from './application/review-votes.service';
import { ReviewsService } from './application/reviews.service';
import { DISCUSSION_NOTIFIER_PORT } from './domain/ports/discussion-notifier.port';
import { REVIEW_REACTION_REPOSITORY } from './domain/repositories/review-reaction.repository.interface';
import { REVIEW_REPLY_REPOSITORY } from './domain/repositories/review-reply.repository.interface';
import { REVIEW_REPORT_REPOSITORY } from './domain/repositories/review-report.repository.interface';
import { REVIEW_THREAD_MUTE_REPOSITORY } from './domain/repositories/review-thread-mute.repository.interface';
import { REVIEW_REPOSITORY } from './domain/repositories/review.repository.interface';
import {
  BullMqDiscussionNotifierAdapter,
  DISCUSSION_NOTIFY_JOB_OPTIONS,
} from './infrastructure/adapters/bullmq-discussion-notifier.adapter';
import { ReviewReactorsQuery } from './infrastructure/queries/review-reactors.query';
import { DrizzleReviewReactionRepository } from './infrastructure/repositories/drizzle-review-reaction.repository';
import { DrizzleReviewReplyRepository } from './infrastructure/repositories/drizzle-review-reply.repository';
import { DrizzleReviewReportRepository } from './infrastructure/repositories/drizzle-review-report.repository';
import { DrizzleReviewThreadMuteRepository } from './infrastructure/repositories/drizzle-review-thread-mute.repository';
import { DrizzleReviewRepository } from './infrastructure/repositories/drizzle-review.repository';
import { AdminReviewsController } from './presentation/controllers/admin-reviews.controller';
import { ReviewsController } from './presentation/controllers/reviews.controller';
import { UserReviewsController } from './presentation/controllers/user-reviews.controller';

/**
 * Reviews module - User reviews system.
 *
 * Handles:
 * - Reviews (1000 chars) with ratings
 * - Like/dislike voting
 * - Replies (nested comments)
 * - Spoiler warnings
 * - Privacy-aware display
 */
@Module({
  imports: [
    DatabaseModule,
    UserMediaModule,
    BullModule.registerQueue({
      name: USER_NOTIFICATIONS_QUEUE,
      defaultJobOptions: DISCUSSION_NOTIFY_JOB_OPTIONS,
    }),
  ],
  providers: [
    ReviewsService,
    ReviewVotesService,
    ReviewReactionsService,
    ReviewRepliesService,
    ReviewViewsService,
    ReviewThreadMutesService,
    ReviewReportsService,
    UserMediaRatingChangedListener,
    ReviewReactorsQuery,
    {
      provide: REVIEW_REPOSITORY,
      useClass: DrizzleReviewRepository,
    },
    {
      provide: REVIEW_REPLY_REPOSITORY,
      useClass: DrizzleReviewReplyRepository,
    },
    {
      provide: DISCUSSION_NOTIFIER_PORT,
      useClass: BullMqDiscussionNotifierAdapter,
    },
    {
      provide: REVIEW_THREAD_MUTE_REPOSITORY,
      useClass: DrizzleReviewThreadMuteRepository,
    },
    {
      provide: REVIEW_REACTION_REPOSITORY,
      useClass: DrizzleReviewReactionRepository,
    },
    {
      provide: REVIEW_REPORT_REPOSITORY,
      useClass: DrizzleReviewReportRepository,
    },
  ],
  controllers: [ReviewsController, UserReviewsController, AdminReviewsController],
  exports: [
    ReviewsService,
    ReviewVotesService,
    ReviewReactionsService,
    ReviewRepliesService,
    ReviewReportsService,
  ],
})
export class ReviewsModule {}
