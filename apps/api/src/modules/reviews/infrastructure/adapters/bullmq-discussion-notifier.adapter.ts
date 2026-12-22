import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';

import { Queue } from 'bullmq';

import type { IReplyNotifierPort } from '@/modules/reviews/domain/ports/reply-notifier.port';
import {
  NOTIFY_REVIEW_REPLY_JOB,
  USER_NOTIFICATIONS_QUEUE,
  buildNotifyReviewReplyJobId,
  type NotifyReviewReplyJobData,
} from '@/modules/shared/contracts';

export const NOTIFY_REVIEW_REPLY_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential' as const, delay: 30_000 },
  removeOnComplete: true,
  removeOnFail: true,
} as const;

@Injectable()
export class BullMqReplyNotifierAdapter implements IReplyNotifierPort {
  constructor(
    @InjectQueue(USER_NOTIFICATIONS_QUEUE)
    private readonly queue: Queue,
  ) {}

  async replyCreated(replyId: string): Promise<void> {
    await this.queue.add(NOTIFY_REVIEW_REPLY_JOB, { replyId } satisfies NotifyReviewReplyJobData, {
      ...NOTIFY_REVIEW_REPLY_JOB_OPTIONS,
      jobId: buildNotifyReviewReplyJobId(replyId),
    });
  }
}
