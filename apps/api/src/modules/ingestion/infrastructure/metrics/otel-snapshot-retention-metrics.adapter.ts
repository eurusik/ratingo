import { Injectable } from '@nestjs/common';

import { type Counter, metrics } from '@opentelemetry/api';

import { type ISnapshotRetentionMetrics } from '@/modules/ingestion/domain/ports/snapshot-retention-metrics.port';
import { METER_NAME, SNAPSHOTS_RETENTION_METRIC } from '@/telemetry/telemetry.constants';

const OUTCOME = { DELETED: 'deleted', FAILED: 'failed' } as const;

@Injectable()
export class OtelSnapshotRetentionMetricsAdapter implements ISnapshotRetentionMetrics {
  private readonly counter: Counter = metrics
    .getMeter(METER_NAME)
    .createCounter(SNAPSHOTS_RETENTION_METRIC, {
      description:
        'Watcher snapshot retention after each full sync-snapshots run, by outcome: deleted (snapshots older than the daily window that a later one of the same title, region and week replaces) or failed (runs that stopped on an error)',
    });

  constructor() {
    for (const outcome of Object.values(OUTCOME)) {
      this.counter.add(0, { outcome });
    }
  }

  recordDeleted(snapshots: number): void {
    this.counter.add(snapshots, { outcome: OUTCOME.DELETED });
  }

  recordFailure(): void {
    this.counter.add(1, { outcome: OUTCOME.FAILED });
  }
}
