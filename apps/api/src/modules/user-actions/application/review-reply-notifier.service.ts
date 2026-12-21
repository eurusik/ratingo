import { Inject, Injectable, Logger } from '@nestjs/common';

import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import type { BackfillReviewReplyNotificationsJobData } from '@/modules/shared/contracts';

import type { ReplyPosition } from '../domain/entities/review-reply-notification.entity';
import {
  backfillReadAt,
  backfillStartMs,
  toReplyNotifications,
} from '../domain/policies/reply-recipients.policy';
import {
  REVIEW_REPLY_CONTEXT_PORT,
  type IReviewReplyContextPort,
} from '../domain/ports/review-reply-context.port';
import {
  USER_NOTIFICATION_REPOSITORY,
  type IUserNotificationRepository,
} from '../domain/repositories/user-notification.repository.interface';

export const REVIEW_REPLY_BACKFILL_PAGE_SIZE = 500;

export interface ReviewReplyBackfillResult {
  replies: number;
  created: number;
}

@Injectable()
export class ReviewReplyNotifier {
  private readonly logger = new Logger(ReviewReplyNotifier.name);

  constructor(
    @Inject(REVIEW_REPLY_CONTEXT_PORT)
    private readonly contextPort: IReviewReplyContextPort,
    @Inject(USER_NOTIFICATION_REPOSITORY)
    private readonly notificationRepo: IUserNotificationRepository,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async notifyReply(replyId: string): Promise<number> {
    const context = await this.contextPort.findByReply(replyId);
    if (!context) {
      this.logger.debug({ message: 'review.reply.notify_skipped', replyId });
      return 0;
    }
    const created = await this.notificationRepo.createMany(toReplyNotifications(context, null));
    this.logger.debug({ message: 'review.reply.notified', replyId, created });
    return created;
  }

  async backfill({
    sinceDays,
    unreadDays,
  }: BackfillReviewReplyNotificationsJobData): Promise<ReviewReplyBackfillResult> {
    const now = this.clock.now();
    const since = new Date(backfillStartMs(now, sinceDays));
    const result: ReviewReplyBackfillResult = { replies: 0, created: 0 };
    let after: ReplyPosition | null = null;

    for (;;) {
      const page = await this.contextPort.listSince(since, after, REVIEW_REPLY_BACKFILL_PAGE_SIZE);
      if (page.length === 0) break;

      const rows = page.flatMap((context) =>
        toReplyNotifications(context, backfillReadAt(context.repliedAt, now, unreadDays)),
      );
      result.replies += page.length;
      result.created += await this.notificationRepo.createMany(rows);

      const last = page[page.length - 1];
      after = { repliedAt: last.repliedAt, replyId: last.replyId };
      if (page.length < REVIEW_REPLY_BACKFILL_PAGE_SIZE) break;
    }

    this.logger.log({
      message: 'review.reply.backfill_finished',
      sinceDays,
      unreadDays,
      ...result,
    });
    return result;
  }
}
