import { type IUserNotificationRepository } from '../domain/repositories/user-notification.repository.interface';

import { ModerationNotifier } from './moderation-notifier.service';

describe('ModerationNotifier', () => {
  const repo = { create: jest.fn() };
  const notifier = new ModerationNotifier(repo as unknown as IUserNotificationRepository);

  it('tells a new moderator without a title or a subscription', async () => {
    await notifier.notifyAppointed('user-1');

    expect(repo.create).toHaveBeenCalledWith({
      userId: 'user-1',
      mediaItemId: null,
      subscriptionId: null,
      trigger: 'moderation',
      payload: { moderationEvent: 'appointed' },
    });
  });

  it('lets a failed insert reach the caller, which logs it', async () => {
    repo.create.mockRejectedValueOnce(new Error('db down'));

    await expect(notifier.notifyAppointed('user-1')).rejects.toThrow('db down');
  });
});
