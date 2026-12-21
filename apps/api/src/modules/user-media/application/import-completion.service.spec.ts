import { type IClockPort } from '@/modules/shared/clock';
import { type ImportReviewNotifier } from '@/modules/user-actions/public';

import {
  IMPORT_BATCH_STATUS,
  IMPORT_STALLED_AFTER_MS,
  LINK_PENDING_IMPORTS_MIN_AGE_MS,
} from '../domain/constants/import-pending.constants';
import { type ImportBatch } from '../domain/entities/import-batch';
import { type IImportCompletionRepository } from '../domain/repositories/import-completion.repository.interface';
import { type IImportPendingRepository } from '../domain/repositories/import-pending.repository.interface';

import { ImportCompletionService } from './import-completion.service';

const NOW = new Date('2026-12-15T12:00:00Z');
const ACTIVE_SINCE = new Date(NOW.getTime() - IMPORT_STALLED_AFTER_MS);

function batch(status: ImportBatch['status']): ImportBatch {
  return { id: 'batch-1', userId: 'user-1', status } as ImportBatch;
}

describe('ImportCompletionService', () => {
  let pendingRepo: jest.Mocked<Pick<IImportPendingRepository, 'updateBatchCountersAtomic'>>;
  let completionRepo: jest.Mocked<IImportCompletionRepository>;
  let notifier: { notify: jest.Mock };
  let service: ImportCompletionService;

  beforeEach(() => {
    pendingRepo = { updateBatchCountersAtomic: jest.fn() };
    completionRepo = {
      claimFinishedBatches: jest.fn().mockResolvedValue(['batch-1', 'batch-2']),
      releaseClaim: jest.fn().mockResolvedValue(undefined),
      findLeftovers: jest
        .fn()
        .mockResolvedValue({ source: 'kinorium', missingTitles: 37, showsWithoutProgress: 12 }),
      findUsersWithFinishedBatches: jest.fn().mockResolvedValue([]),
    };
    notifier = { notify: jest.fn().mockResolvedValue(true) };
    const clock: IClockPort = { now: () => NOW };
    service = new ImportCompletionService(
      pendingRepo as unknown as IImportPendingRepository,
      completionRepo,
      notifier as unknown as ImportReviewNotifier,
      clock,
    );
  });

  describe('refreshBatchAndSettle', () => {
    it('leaves a batch that is still running alone', async () => {
      pendingRepo.updateBatchCountersAtomic.mockResolvedValue(
        batch(IMPORT_BATCH_STATUS.PROCESSING),
      );

      await service.refreshBatchAndSettle('batch-1');

      expect(completionRepo.claimFinishedBatches).not.toHaveBeenCalled();
      expect(notifier.notify).not.toHaveBeenCalled();
    });

    it('claims the finished batches of the user before it notifies once', async () => {
      pendingRepo.updateBatchCountersAtomic.mockResolvedValue(batch(IMPORT_BATCH_STATUS.COMPLETED));

      await service.refreshBatchAndSettle('batch-1');

      expect(completionRepo.claimFinishedBatches).toHaveBeenCalledWith({
        userId: 'user-1',
        activeSince: ACTIVE_SINCE,
        claimedAt: NOW,
        finishedBefore: undefined,
      });
      expect(completionRepo.findLeftovers).toHaveBeenCalledWith(['batch-1', 'batch-2']);
      expect(notifier.notify).toHaveBeenCalledTimes(1);
      expect(notifier.notify).toHaveBeenCalledWith({
        userId: 'user-1',
        source: 'kinorium',
        missingTitles: 37,
        showsWithoutProgress: 12,
      });
      expect(completionRepo.claimFinishedBatches.mock.invocationCallOrder[0]).toBeLessThan(
        notifier.notify.mock.invocationCallOrder[0],
      );
    });

    it('does not notify when another call already claimed the batches', async () => {
      pendingRepo.updateBatchCountersAtomic.mockResolvedValue(batch(IMPORT_BATCH_STATUS.COMPLETED));
      completionRepo.claimFinishedBatches.mockResolvedValue([]);

      await service.refreshBatchAndSettle('batch-1');

      expect(completionRepo.findLeftovers).not.toHaveBeenCalled();
      expect(notifier.notify).not.toHaveBeenCalled();
    });

    it('passes no source on when the finished batches came from several sources', async () => {
      pendingRepo.updateBatchCountersAtomic.mockResolvedValue(batch(IMPORT_BATCH_STATUS.COMPLETED));
      completionRepo.findLeftovers.mockResolvedValue({
        source: null,
        missingTitles: 40,
        showsWithoutProgress: 3,
      });

      await service.refreshBatchAndSettle('batch-1');

      expect(notifier.notify).toHaveBeenCalledWith({
        userId: 'user-1',
        source: null,
        missingTitles: 40,
        showsWithoutProgress: 3,
      });
    });

    it('keeps the claim and stays quiet when the import left nothing to review', async () => {
      pendingRepo.updateBatchCountersAtomic.mockResolvedValue(batch(IMPORT_BATCH_STATUS.COMPLETED));
      completionRepo.findLeftovers.mockResolvedValue(null);

      await service.refreshBatchAndSettle('batch-1');

      expect(notifier.notify).not.toHaveBeenCalled();
      expect(completionRepo.releaseClaim).not.toHaveBeenCalled();
    });

    it('releases the claim when the notification cannot be stored, so the sweep retries', async () => {
      pendingRepo.updateBatchCountersAtomic.mockResolvedValue(batch(IMPORT_BATCH_STATUS.COMPLETED));
      notifier.notify.mockRejectedValue(new Error('db down'));

      const refreshed = await service.refreshBatchAndSettle('batch-1');

      expect(refreshed?.status).toBe(IMPORT_BATCH_STATUS.COMPLETED);
      expect(completionRepo.releaseClaim).toHaveBeenCalledWith(['batch-1', 'batch-2']);
    });

    it('returns the refreshed batch even when the claim itself fails', async () => {
      pendingRepo.updateBatchCountersAtomic.mockResolvedValue(batch(IMPORT_BATCH_STATUS.COMPLETED));
      completionRepo.claimFinishedBatches.mockRejectedValue(new Error('db down'));

      await expect(service.refreshBatchAndSettle('batch-1')).resolves.toMatchObject({
        id: 'batch-1',
      });
    });
  });

  describe('settleFinishedImports', () => {
    it('goes on with the other users when one of them fails', async () => {
      completionRepo.findUsersWithFinishedBatches.mockResolvedValue(['user-1', 'user-2']);
      completionRepo.claimFinishedBatches
        .mockRejectedValueOnce(new Error('db down'))
        .mockResolvedValueOnce(['batch-7']);

      await expect(service.settleFinishedImports(50)).resolves.toBe(1);
      expect(notifier.notify).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-2' }));
    });

    it('ends the sweep quietly when it cannot look up the users', async () => {
      completionRepo.findUsersWithFinishedBatches.mockRejectedValue(new Error('db down'));

      await expect(service.settleFinishedImports(50)).resolves.toBe(0);
      expect(completionRepo.claimFinishedBatches).not.toHaveBeenCalled();
    });

    it('does not throw when releasing the claim fails too', async () => {
      completionRepo.findUsersWithFinishedBatches.mockResolvedValue(['user-1']);
      notifier.notify.mockRejectedValue(new Error('db down'));
      completionRepo.releaseClaim.mockRejectedValue(new Error('db still down'));

      await expect(service.settleFinishedImports(50)).resolves.toBe(0);
    });

    it('notifies each user with finished imports once and counts the notifications', async () => {
      completionRepo.findUsersWithFinishedBatches.mockResolvedValue(['user-1', 'user-2']);
      completionRepo.claimFinishedBatches
        .mockResolvedValueOnce(['batch-1'])
        .mockResolvedValueOnce(['batch-7']);
      completionRepo.findLeftovers
        .mockResolvedValueOnce({ source: 'imdb', missingTitles: 3, showsWithoutProgress: 0 })
        .mockResolvedValueOnce(null);

      await expect(service.settleFinishedImports(50)).resolves.toBe(1);

      expect(completionRepo.findUsersWithFinishedBatches).toHaveBeenCalledWith(
        ACTIVE_SINCE,
        new Date(NOW.getTime() - LINK_PENDING_IMPORTS_MIN_AGE_MS),
        50,
      );
      expect(notifier.notify).toHaveBeenCalledTimes(1);
      expect(notifier.notify).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-1' }));
    });

    it('claims only batches that finished before the sweep cutoff', async () => {
      completionRepo.findUsersWithFinishedBatches.mockResolvedValue(['user-1']);

      await service.settleFinishedImports(50);

      expect(completionRepo.claimFinishedBatches).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-1',
          finishedBefore: new Date(NOW.getTime() - LINK_PENDING_IMPORTS_MIN_AGE_MS),
        }),
      );
    });
  });
});
