import { type IUserNotificationRepository } from '../domain/repositories/user-notification.repository.interface';

import { ImportReviewNotifier } from './import-review-notifier.service';

describe('ImportReviewNotifier', () => {
  const notice = {
    userId: 'user-1',
    source: 'kinorium',
    missingTitles: 37,
    showsWithoutProgress: 12,
  };
  let repo: jest.Mocked<Pick<IUserNotificationRepository, 'create'>>;
  let notifier: ImportReviewNotifier;

  beforeEach(() => {
    repo = { create: jest.fn() };
    notifier = new ImportReviewNotifier(repo as unknown as IUserNotificationRepository);
  });

  it('stores one notification without a title', async () => {
    repo.create.mockResolvedValue({ id: 'notif-1' } as never);

    await expect(notifier.notify(notice)).resolves.toBe(true);
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'user-1', mediaItemId: null, trigger: 'import_review' }),
    );
  });

  it('stores nothing when the import left nothing to review', async () => {
    await expect(
      notifier.notify({ ...notice, missingTitles: 0, showsWithoutProgress: 0 }),
    ).resolves.toBe(false);
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('lets a failed insert reach the caller so it can release its claim', async () => {
    repo.create.mockRejectedValue(new Error('db down'));

    await expect(notifier.notify(notice)).rejects.toThrow('db down');
  });
});
