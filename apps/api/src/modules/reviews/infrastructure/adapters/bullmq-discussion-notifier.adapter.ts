import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';

import { Queue } from 'bullmq';

import type { ReactionTarget } from '@/modules/reviews/domain/entities/review-reaction.entity';
import type { IDiscussionNotifierPort } from '@/modules/reviews/domain/ports/discussion-notifier.port';
import {
  NOTIFY_REVIEW_REACTION_JOB,
  NOTIFY_REVIEW_REPLY_JOB,
  USER_NOTIFICATIONS_QUEUE,
  buildNotifyReviewReactionJobId,
  buildNotifyReviewReplyJobId,
  type NotifyReviewReactionJobData,
  type NotifyReviewReplyJobData,
} from '@/modules/shared/contracts';

export const DISCUSSION_NOTIFY_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential' as const, delay: 30_000 },
  removeOnComplete: true,
  removeOnFail: true,
} as const;

@Injectable()
export class BullMqDiscussionNotifierAdapter implements IDiscussionNotifierPort {
  constructor(
    @InjectQueue(USER_NOTIFICATIONS_QUEUE)
    private readonly queue: Queue,
  ) {}

  async replyCreated(replyId: string): Promise<void> {
    await this.queue.add(NOTIFY_REVIEW_REPLY_JOB, { replyId } satisfies NotifyReviewReplyJobData, {
      ...DISCUSSION_NOTIFY_JOB_OPTIONS,
      jobId: buildNotifyReviewReplyJobId(replyId),
    });
  }

  async reactionAdded(target: ReactionTarget, actorId: string): Promise<void> {
    await this.queue.add(
      NOTIFY_REVIEW_REACTION_JOB,
      { target, actorId } satisfies NotifyReviewReactionJobData,
      {
        ...DISCUSSION_NOTIFY_JOB_OPTIONS,
        jobId: buildNotifyReviewReactionJobId(target, actorId),
      },
    );
  }
}
