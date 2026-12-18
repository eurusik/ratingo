import { Inject, Injectable, Logger } from '@nestjs/common';

import { errorMessage } from '@/common/utils/error.utils';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { ImportReviewNotifier } from '@/modules/user-actions/public';

import {
  IMPORT_BATCH_STATUS,
  IMPORT_PENDING_REPOSITORY,
  IMPORT_STALLED_AFTER_MS,
  LINK_PENDING_IMPORTS_MIN_AGE_MS,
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

  async refreshBatchAndSettle(batchId: string): Promise<ImportBatch | null> {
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
    const finishedBefore = this.sweepCutoff();
    const users = await this.findUsersToSettle(finishedBefore, limit);
    let notified = 0;
    let failed = 0;
    for (const userId of users) {
      try {
        if (await this.settleUser(userId, finishedBefore)) notified++;
      } catch (error) {
        failed++;
        this.logger.warn({
          message: 'import.completion.settle_failed',
          userId,
          error: errorMessage(error),
        });
      }
    }
    if (users.length > 0) {
      this.logger.log({
        message: 'import.completion.swept',
        users: users.length,
        notified,
        failed,
      });
    }
    return notified;
  }

  private sweepCutoff(): Date {
    return new Date(this.clock.now().getTime() - LINK_PENDING_IMPORTS_MIN_AGE_MS);
  }

  private async findUsersToSettle(finishedBefore: Date, limit: number): Promise<string[]> {
    try {
      return await this.completionRepo.findUsersWithFinishedBatches(
        this.activeSince(),
        finishedBefore,
        limit,
      );
    } catch (error) {
      this.logger.warn({ message: 'import.completion.sweep_failed', error: errorMessage(error) });
      return [];
    }
  }

  private async settleUser(userId: string, finishedBefore?: Date): Promise<boolean> {
    const batchIds = await this.completionRepo.claimFinishedBatches({
      userId,
      activeSince: this.activeSince(),
      claimedAt: this.clock.now(),
      finishedBefore,
    });
    if (batchIds.length === 0) return false;

    try {
      const leftovers = await this.completionRepo.findLeftovers(batchIds);
      if (!leftovers) return false;
      return await this.notifier.notify({ userId, ...leftovers });
    } catch (error) {
      this.logger.warn({
        message: 'import.completion.notify_failed',
        userId,
        batches: batchIds.length,
        error: errorMessage(error),
      });
      await this.releaseClaim(userId, batchIds);
      return false;
    }
  }

  private async releaseClaim(userId: string, batchIds: string[]): Promise<void> {
    try {
      await this.completionRepo.releaseClaim(batchIds);
    } catch (error) {
      this.logger.error({
        message: 'import.completion.release_failed',
        userId,
        batchIds,
        error: errorMessage(error),
      });
    }
  }

  private activeSince(): Date {
    return new Date(this.clock.now().getTime() - IMPORT_STALLED_AFTER_MS);
  }
}
