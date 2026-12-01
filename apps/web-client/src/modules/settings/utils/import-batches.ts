import type { ImportBatchStatus, ImportResult } from '@/core/api/user-media.client';

export function batchesOfImport(
  pendingBatch: ImportResult['pendingBatch'],
  statuses: readonly ImportBatchStatus[] | undefined,
): ImportBatchStatus[] {
  if (!pendingBatch) return [];
  const ids = new Set(pendingBatch.batchIds ?? [pendingBatch.batchId]);
  return (statuses ?? []).filter((batch) => ids.has(batch.batchId));
}
