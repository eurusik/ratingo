import { Inject, Injectable, Logger } from '@nestjs/common';

import { errorMessage } from '@/common/utils/error.utils';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { ImportReviewNotifier } from '@/modules/user-actions/public';

import {
  IMPORT_BATCH_STATUS,
  IMPORT_PENDING_REPOSITORY,
  IMPORT_STALLED_AFTER_MS,
} from '../domain/constants/import-pending.constants';
import { type ImportBatch } from '../domain/entities/import-batch';
import {
  IMPORT_COMPLETION_REPOSITORY,
  type IImportCompletionRepository,
} from '../domain/repositories/import-completion.repository.interface';
import { type IImportPendingRepository } from '../domain/repositories/import-pending.repository.interface';

@Injectable()
export class ImportCompletionService {
  private readonly logger = new Logger(ImportCompletionService.name);

  constructor(
    @Inject(IMPORT_PENDING_REPOSITORY)
    private readonly pendingRepo: IImportPendingRepository,
    @Inject(IMPORT_COMPLETION_REPOSITORY)
    private readonly completionRepo: IImportCompletionRepository,
    private readonly notifier: ImportReviewNotifier,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async refreshBatch(batchId: string): Promise<ImportBatch | null> {
    const batch = await this.pendingRepo.updateBatchCountersAtomic(batchId);
    if (batch?.status !== IMPORT_BATCH_STATUS.COMPLETED) return batch;
    try {
      await this.settleUser(batch.userId);
    } catch (error) {
      this.logger.warn({
        message: 'import.completion.settle_failed',
        batchId,
        userId: batch.userId,
        error: errorMessage(error),
      });
    }
    return batch;
  }

  async settleFinishedImports(limit: number): Promise<number> {
    const users = await this.completionRepo.findUsersWithFinishedBatches(this.activeSince(), limit);
    let notified = 0;
    for (const userId of users) {
      if (await this.settleUser(userId)) notified++;
    }
    if (users.length > 0) {
      this.logger.log({ message: 'import.completion.swept', users: users.length, notified });
    }
    return notified;
  }

  private async settleUser(userId: string): Promise<boolean> {
    const batchIds = await this.completionRepo.claimFinishedBatches(
      userId,
      this.activeSince(),
      this.clock.now(),
    );
    if (batchIds.length === 0) return false;

    try {
      const leftovers = await this.completionRepo.findLeftovers(batchIds);
      if (!leftovers) return false;
      return await this.notifier.notify({ userId, ...leftovers });
    } catch (error) {
      await this.completionRepo.releaseClaim(batchIds);
      this.logger.warn({
        message: 'import.completion.notify_failed',
        userId,
        batches: batchIds.length,
        error: errorMessage(error),
      });
      return false;
    }
  }

  private activeSince(): Date {
    return new Date(this.clock.now().getTime() - IMPORT_STALLED_AFTER_MS);
  }
}
