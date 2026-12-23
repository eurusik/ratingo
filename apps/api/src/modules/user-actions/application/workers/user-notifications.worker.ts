import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';

import { type Job } from 'bullmq';

import { WithJobLogContext } from '@/common/logging/with-job-log-context.decorator';
import {
  type BackfillReviewReplyNotificationsJobData,
  type NotifyPersonWorkJobData,
  type NotifyReviewReactionJobData,
  type NotifyReviewReplyJobData,
} from '@/modules/shared/contracts';
import {
  USER_NOTIFICATIONS_JOB,
  USER_NOTIFICATIONS_QUEUE,
} from '@/modules/user-actions/user-actions.constants';

import { MovieReleaseNotifier } from '../movie-release-notifier.service';
import { PersonWorkNotifier } from '../person-work-notifier.service';
import { ReviewReactionNotifier } from '../review-reaction-notifier.service';
import { ReviewReplyNotifier } from '../review-reply-notifier.service';

@Processor(USER_NOTIFICATIONS_QUEUE, { concurrency: 1 })
export class UserNotificationsWorker extends WorkerHost {
  private readonly logger = new Logger(UserNotificationsWorker.name);

  constructor(
    private readonly movieReleaseNotifier: MovieReleaseNotifier,
    private readonly personWorkNotifier: PersonWorkNotifier,
    private readonly reviewReplyNotifier: ReviewReplyNotifier,
    private readonly reviewReactionNotifier: ReviewReactionNotifier,
  ) {
    super();
  }

  @WithJobLogContext(USER_NOTIFICATIONS_QUEUE)
  async process(job: Job): Promise<void> {
    switch (job.name) {
      case USER_NOTIFICATIONS_JOB.NOTIFY_MOVIE_RELEASES:
        await this.movieReleaseNotifier.notifyMovieReleases();
        break;
      case USER_NOTIFICATIONS_JOB.NOTIFY_PERSON_WORK:
        await this.notifyPersonWork(job as Job<NotifyPersonWorkJobData>);
        break;
      case USER_NOTIFICATIONS_JOB.SWEEP_PERSON_WORK:
        await this.personWorkNotifier.sweepUnclaimedTitles();
        break;
      case USER_NOTIFICATIONS_JOB.NOTIFY_REVIEW_REPLY:
        await this.reviewReplyNotifier.notifyReply(
          (job as Job<NotifyReviewReplyJobData>).data.replyId,
        );
        break;
      case USER_NOTIFICATIONS_JOB.NOTIFY_REVIEW_REACTION:
        await this.notifyReviewReaction(job as Job<NotifyReviewReactionJobData>);
        break;
      case USER_NOTIFICATIONS_JOB.BACKFILL_REVIEW_REPLY_NOTIFICATIONS:
        await this.reviewReplyNotifier.backfill(
          (job as Job<BackfillReviewReplyNotificationsJobData>).data,
        );
        break;
      default:
        this.logger.warn(`Unknown job type: ${job.name}`);
    }
  }

  private async notifyReviewReaction({ data }: Job<NotifyReviewReactionJobData>): Promise<void> {
    await this.reviewReactionNotifier.notifyReaction(data.target, data.actorId);
  }

  private async notifyPersonWork({ data }: Job<NotifyPersonWorkJobData>): Promise<void> {
    await this.personWorkNotifier.notifyPersonWork({
      mediaType: data.mediaType,
      titleTmdbId: data.titleTmdbId,
    });
  }
}
