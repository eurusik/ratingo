export interface ISnapshotRetentionMetrics {
  recordDeleted(snapshots: number): void;
  recordFailure(): void;
}

export const SNAPSHOT_RETENTION_METRICS_PORT = Symbol('SNAPSHOT_RETENTION_METRICS_PORT');
