import type { IClockPort } from '@/modules/shared/clock';

import type { ReplyNotificationContext } from '../domain/entities/review-reply-notification.entity';
import type { IReviewReplyContextPort } from '../domain/ports/review-reply-context.port';
import type { IUserNotificationRepository } from '../domain/repositories/user-notification.repository.interface';

import {
  REVIEW_REPLY_BACKFILL_PAGE_SIZE,
  ReviewReplyNotifier,
} from './review-reply-notifier.service';

const DAY_MS = 86_400_000;
const now = new Date('2026-12-21T12:00:00Z');

function context(index: number, daysAgo: number): ReplyNotificationContext {
  return {
    replyId: `reply-${index}`,
    reviewId: 'review-1',
    mediaItemId: 'media-1',
    actorId: 'actor',
    repliedAt: new Date(now.getTime() - daysAgo * DAY_MS),
    reviewAuthorId: 'review-author',
    answeredAuthorId: null,
    mutedUserIds: [],
    optedOutUserIds: [],
  };
}

describe('ReviewReplyNotifier', () => {
  let contextPort: jest.Mocked<IReviewReplyContextPort>;
  let notificationRepo: { createMany: jest.Mock };
  let service: ReviewReplyNotifier;

  beforeEach(() => {
    contextPort = {
      findByReply: jest.fn().mockResolvedValue(context(1, 0)),
      listSince: jest.fn().mockResolvedValue([]),
    };
    notificationRepo = {
      createMany: jest.fn(async (rows: unknown[]) => rows.length),
    };
    const clock: IClockPort = { now: () => now };
    service = new ReviewReplyNotifier(
      contextPort,
      notificationRepo as unknown as IUserNotificationRepository,
      clock,
    );
  });

  it('creates an unread notification for each recipient of a new reply', async () => {
    await expect(service.notifyReply('reply-1')).resolves.toBe(1);

    expect(notificationRepo.createMany).toHaveBeenCalledWith([
      expect.objectContaining({
        userId: 'review-author',
        trigger: 'review_reply',
        payload: { reviewId: 'review-1', replyId: 'reply-1' },
        readAt: null,
      }),
    ]);
  });

  it('creates nothing when the reply or its review was deleted', async () => {
    contextPort.findByReply.mockResolvedValue(null);

    await expect(service.notifyReply('reply-1')).resolves.toBe(0);
    expect(notificationRepo.createMany).not.toHaveBeenCalled();
  });

  it('backfills 30 days, unread for the last 7 and read before that', async () => {
    contextPort.listSince.mockResolvedValueOnce([context(1, 20), context(2, 3)]);

    await expect(service.backfill({ sinceDays: 30, unreadDays: 7 })).resolves.toEqual({
      replies: 2,
      created: 2,
    });

    expect(contextPort.listSince).toHaveBeenCalledWith(
      new Date(now.getTime() - 30 * DAY_MS),
      null,
      REVIEW_REPLY_BACKFILL_PAGE_SIZE,
    );
    const [rows] = notificationRepo.createMany.mock.calls[0] as [
      { payload: { replyId: string }; readAt: Date | null }[],
    ];
    expect(rows.map((row) => [row.payload.replyId, row.readAt])).toEqual([
      ['reply-1', now],
      ['reply-2', null],
    ]);
  });

  it('pages through replies with the last one as the cursor', async () => {
    const fullPage = Array.from({ length: REVIEW_REPLY_BACKFILL_PAGE_SIZE }, (_, i) =>
      context(i, 10),
    );
    contextPort.listSince.mockResolvedValueOnce(fullPage).mockResolvedValueOnce([context(999, 1)]);

    const result = await service.backfill({ sinceDays: 30, unreadDays: 7 });

    expect(result.replies).toBe(REVIEW_REPLY_BACKFILL_PAGE_SIZE + 1);
    const last = fullPage[fullPage.length - 1];
    expect(contextPort.listSince).toHaveBeenLastCalledWith(
      expect.any(Date),
      { repliedAt: last.repliedAt, replyId: last.replyId },
      REVIEW_REPLY_BACKFILL_PAGE_SIZE,
    );
    expect(contextPort.listSince).toHaveBeenCalledTimes(2);
  });
});
