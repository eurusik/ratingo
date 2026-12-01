import type { ImportBatch, MediaImportResult } from '@/shared/api';

export interface BatchProgress {
  source: string;
  done: number;
  total: number;
  batchIds: string[];
}

export type BatchOutcome = 'running' | 'completed' | 'cancelled' | 'unknown';

export interface ImportProgress {
  outcome: BatchOutcome;
  added: number;
  existing: number;
  notFound: number;
  searching: number;
  failed: number;
  done: number;
  total: number;
}

const PROCESSING: ImportBatch['status'] = 'processing';

export function runningProgress(
  batches: readonly ImportBatch[] | undefined,
): BatchProgress | undefined {
  const running = batches?.filter((batch) => batch.status === PROCESSING) ?? [];
  if (running.length === 0) return undefined;
  const latest = running.reduce((newest, batch) =>
    batch.createdAt > newest.createdAt ? batch : newest,
  );
  return {
    source: latest.source,
    done: running.reduce((sum, batch) => sum + batch.completedCount + batch.failedCount, 0),
    total: running.reduce((sum, batch) => sum + batch.totalItems, 0),
    batchIds: running.map((batch) => batch.batchId),
  };
}

function outcomeOf(listed: readonly ImportBatch[], isLoaded: boolean): BatchOutcome {
  if (!isLoaded || listed.some((batch) => batch.status === PROCESSING)) return 'running';
  if (listed.length === 0) return 'unknown';
  return listed.some((batch) => batch.status === 'cancelled') ? 'cancelled' : 'completed';
}

const sum = (batches: readonly ImportBatch[], pick: (batch: ImportBatch) => number) =>
  batches.reduce((total, batch) => total + pick(batch), 0);

export function importProgress(
  result: MediaImportResult,
  batches: readonly ImportBatch[] | undefined,
): ImportProgress {
  const pending = result.pendingBatch;
  if (!pending) {
    return {
      outcome: 'completed',
      added: result.imported,
      existing: result.skipped,
      notFound: result.notFound,
      searching: 0,
      failed: 0,
      done: 0,
      total: 0,
    };
  }

  const ids = new Set(pending.batchIds ?? [pending.batchId]);
  const listed = batches?.filter((batch) => ids.has(batch.batchId)) ?? [];
  const outcome = outcomeOf(listed, batches !== undefined);
  const linked = sum(listed, (batch) => batch.completedCount);
  const failed = sum(listed, (batch) => batch.failedCount);
  const alreadyThere = sum(listed, (batch) => batch.existingCount ?? 0);
  const total = listed.length > 0 ? sum(listed, (batch) => batch.totalItems) : pending.totalItems;

  return {
    outcome,
    added: result.imported + linked - alreadyThere,
    existing: result.skipped + alreadyThere,
    notFound: result.notFound,
    searching: outcome === 'running' ? Math.max(0, total - linked - failed) : 0,
    failed,
    done: linked + failed,
    total,
  };
}

export function isAnyRunning(batches: readonly ImportBatch[] | undefined): boolean {
  return batches?.some((batch) => batch.status === PROCESSING) ?? false;
}
