import { Inject, Injectable, Logger } from '@nestjs/common';

import { addUtcDays } from '@/common/utils/date.util';
import { errorMessage } from '@/common/utils/error.utils';
import { SNAPSHOT_RETENTION } from '@/modules/ingestion/domain/constants/snapshot-retention.constants';
import {
  type ISnapshotRetentionMetrics,
  SNAPSHOT_RETENTION_METRICS_PORT,
} from '@/modules/ingestion/domain/ports/snapshot-retention-metrics.port';
import {
  type ISnapshotsRepository,
  SNAPSHOTS_REPOSITORY,
} from '@/modules/ingestion/domain/repositories/snapshots.repository.interface';

@Injectable()
export class SnapshotRetentionService {
  private readonly logger = new Logger(SnapshotRetentionService.name);

  constructor(
    @Inject(SNAPSHOTS_REPOSITORY)
    private readonly snapshots: Pick<ISnapshotsRepository, 'deleteSupersededWithinWeeksBefore'>,
    @Inject(SNAPSHOT_RETENTION_METRICS_PORT)
    private readonly metrics: ISnapshotRetentionMetrics,
  ) {}

  async keepWeeklyBeyondDailyWindow(today: Date): Promise<void> {
    const before = addUtcDays(today, -SNAPSHOT_RETENTION.DAILY_RETENTION_DAYS);
    const progress = { deleted: 0 };
    try {
      await this.deleteInBatches(before, progress);
    } catch (error) {
      this.metrics.recordFailure();
      this.logger.warn({
        message: 'ingestion.snapshots.retention_failed',
        deleted: progress.deleted,
        reason: errorMessage(error),
      });
      return;
    }
    this.logger.log({
      message: 'ingestion.snapshots.retention_applied',
      deleted: progress.deleted,
      before: before.toISOString(),
    });
  }

  private async deleteInBatches(before: Date, progress: { deleted: number }): Promise<void> {
    let batch: number = SNAPSHOT_RETENTION.DELETE_BATCH_SIZE;
    while (batch === SNAPSHOT_RETENTION.DELETE_BATCH_SIZE) {
      batch = await this.snapshots.deleteSupersededWithinWeeksBefore(
        before,
        SNAPSHOT_RETENTION.DELETE_BATCH_SIZE,
      );
      progress.deleted += batch;
      if (batch > 0) {
        this.metrics.recordDeleted(batch);
      }
    }
  }
}
