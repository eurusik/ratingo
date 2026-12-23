import type { IReviewReactionContextPort } from '../domain/ports/review-reaction-context.port';
import type { IUserNotificationRepository } from '../domain/repositories/user-notification.repository.interface';

import { ReviewReactionNotifier } from './review-reaction-notifier.service';

describe('ReviewReactionNotifier', () => {
  const target = { kind: 'review', id: 'review-1' } as const;
  let contextPort: jest.Mocked<IReviewReactionContextPort>;
  let notificationRepo: { createMany: jest.Mock };
  let notifier: ReviewReactionNotifier;

  beforeEach(() => {
    contextPort = {
      findByTarget: jest.fn().mockResolvedValue({
        reviewId: 'review-1',
        replyId: null,
        mediaItemId: 'media-1',
        ownerId: 'owner',
        threadMuted: false,
        optedOut: false,
      }),
    };
    notificationRepo = { createMany: jest.fn(async (rows: unknown[]) => rows.length) };
    notifier = new ReviewReactionNotifier(
      contextPort,
      notificationRepo as unknown as IUserNotificationRepository,
    );
  });

  it('stores a notification for the author', async () => {
    await expect(notifier.notifyReaction(target, 'viewer')).resolves.toBe(1);

    expect(contextPort.findByTarget).toHaveBeenCalledWith(target);
    expect(notificationRepo.createMany).toHaveBeenCalledWith([
      expect.objectContaining({ userId: 'owner', trigger: 'review_reaction' }),
    ]);
  });

  it('stores nothing when the review or reply is gone', async () => {
    contextPort.findByTarget.mockResolvedValue(null);

    await expect(notifier.notifyReaction(target, 'viewer')).resolves.toBe(0);
    expect(notificationRepo.createMany).not.toHaveBeenCalled();
  });
});
