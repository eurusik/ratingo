import type { ImportBatch, MediaImportResult } from '@/shared/api';
import { importProgress, isAnyRunning, runningProgress } from './import-batches';

function batch(overrides: Partial<ImportBatch>): ImportBatch {
  return {
    batchId: 'b1',
    source: 'imdb',
    totalItems: 10,
    completedCount: 0,
    failedCount: 0,
    existingCount: 0,
    status: 'processing',
    createdAt: '2026-11-16T10:00:00Z',
    ...overrides,
  };
}

describe('runningProgress', () => {
  it('is empty when nothing is processing', () => {
    expect(runningProgress(undefined)).toBeUndefined();
    expect(runningProgress([batch({ status: 'completed' })])).toBeUndefined();
  });

  it('adds up processed items across running batches and names the newest source', () => {
    expect(
      runningProgress([
        batch({ batchId: 'a', completedCount: 3, failedCount: 1 }),
        batch({
          batchId: 'b',
          source: 'tmdb',
          totalItems: 2,
          completedCount: 1,
          createdAt: '2026-11-16T11:00:00Z',
        }),
        batch({ batchId: 'c', status: 'cancelled', totalItems: 50 }),
      ]),
    ).toEqual({ source: 'tmdb', done: 5, total: 12, batchIds: ['a', 'b'] });
  });
});

const RESULT: MediaImportResult = {
  imported: 1,
  skipped: 2,
  notFound: 1,
  durationMs: 10,
  details: { imported: [], skipped: [], notFound: [] },
  pendingBatch: { batchId: 'a', batchIds: ['a', 'b'], totalItems: 5 },
};

describe('importProgress', () => {
  it('counts every pending title as searching until the batch list loads', () => {
    expect(importProgress(RESULT, undefined)).toEqual({
      outcome: 'running',
      added: 1,
      existing: 2,
      notFound: 1,
      searching: 5,
      failed: 0,
      done: 0,
      total: 5,
    });
  });

  it('adds linked titles and background misses across all batches of the import', () => {
    const batches = [
      batch({
        batchId: 'a',
        totalItems: 3,
        completedCount: 2,
        failedCount: 1,
        status: 'completed',
      }),
      batch({ batchId: 'b', totalItems: 2, completedCount: 1 }),
      batch({ batchId: 'other', completedCount: 9 }),
    ];
    expect(importProgress(RESULT, batches)).toEqual({
      outcome: 'running',
      added: 4,
      existing: 2,
      notFound: 1,
      searching: 1,
      failed: 1,
      done: 4,
      total: 5,
    });
  });

  it('counts linked titles the user already had as existing, not added', () => {
    const reimport = [
      batch({
        batchId: 'a',
        totalItems: 3,
        completedCount: 3,
        existingCount: 2,
        status: 'completed',
      }),
      batch({
        batchId: 'b',
        totalItems: 2,
        completedCount: 2,
        existingCount: 2,
        status: 'completed',
      }),
    ];
    expect(importProgress(RESULT, reimport)).toMatchObject({ added: 2, existing: 6 });
  });

  it('reports a finished import, a cancelled one and batches that dropped off the list', () => {
    const finished = [
      batch({ batchId: 'a', totalItems: 3, completedCount: 3, status: 'completed' }),
      batch({ batchId: 'b', totalItems: 2, completedCount: 2, status: 'completed' }),
    ];
    expect(importProgress(RESULT, finished)).toMatchObject({ outcome: 'completed', added: 6 });
    expect(importProgress(RESULT, [batch({ batchId: 'a', status: 'cancelled' })]).outcome).toBe(
      'cancelled',
    );
    expect(importProgress(RESULT, []).outcome).toBe('unknown');
  });

  it('falls back to the single batch id of results saved before batchIds existed', () => {
    const saved = { ...RESULT, pendingBatch: { batchId: 'a', totalItems: 3 } };
    const batches = [
      batch({ batchId: 'a', totalItems: 3, completedCount: 3, status: 'completed' }),
    ];
    expect(importProgress(saved as unknown as MediaImportResult, batches)).toMatchObject({
      outcome: 'completed',
      added: 4,
    });
  });

  it('is just the immediate result when nothing was queued', () => {
    const { pendingBatch: _pending, ...immediate } = RESULT;
    expect(importProgress(immediate, undefined)).toMatchObject({
      outcome: 'completed',
      added: 1,
      notFound: 1,
      searching: 0,
    });
  });
});

describe('isAnyRunning', () => {
  it('is true while one batch processes', () => {
    expect(isAnyRunning([batch({ status: 'completed' }), batch({})])).toBe(true);
    expect(isAnyRunning([])).toBe(false);
  });
});
