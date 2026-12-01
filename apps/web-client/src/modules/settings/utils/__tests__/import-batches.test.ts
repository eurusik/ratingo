import type { ImportBatchStatus } from '@/core/api/user-media.client';
import { batchesOfImport } from '../import-batches';

function batch(batchId: string, status: ImportBatchStatus['status']): ImportBatchStatus {
  return {
    batchId,
    source: 'imdb',
    totalItems: 5,
    completedCount: 0,
    failedCount: 0,
    existingCount: 0,
    status,
    createdAt: '2026-12-01T10:00:00Z',
  };
}

describe('batchesOfImport', () => {
  const statuses = [batch('a', 'processing'), batch('b', 'processing'), batch('old', 'completed')];

  it('keeps only the batches this import created', () => {
    const pending = { batchId: 'a', batchIds: ['a', 'b'], totalItems: 10 };
    expect(batchesOfImport(pending, statuses).map((item) => item.batchId)).toEqual(['a', 'b']);
  });

  it('falls back to the single batch id of results without batchIds', () => {
    const pending = { batchId: 'a', totalItems: 5 } as Parameters<typeof batchesOfImport>[0];
    expect(batchesOfImport(pending, statuses).map((item) => item.batchId)).toEqual(['a']);
  });

  it('is empty without a pending batch or before statuses load', () => {
    expect(batchesOfImport(undefined, statuses)).toEqual([]);
    expect(batchesOfImport({ batchId: 'a', batchIds: ['a'], totalItems: 5 }, undefined)).toEqual(
      [],
    );
  });
});
