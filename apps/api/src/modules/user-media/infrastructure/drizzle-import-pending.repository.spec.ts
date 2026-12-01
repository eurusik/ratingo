import { Test, TestingModule } from '@nestjs/testing';
import { PgDialect } from 'drizzle-orm/pg-core';
import { sql, type SQL } from 'drizzle-orm';

import { DATABASE_CONNECTION } from '@/database/database.module';
import {
  IMPORT_BATCH_STATUS,
  IMPORT_PENDING_STATUS,
} from '../domain/constants/import-pending.constants';

import { DrizzleImportPendingRepository } from './drizzle-import-pending.repository';

const makeBatchRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'batch-1',
  userId: 'user-1',
  source: 'kinobaza',
  totalItems: 2,
  completedCount: 0,
  failedCount: 0,
  status: IMPORT_BATCH_STATUS.PROCESSING,
  createdAt: new Date('2025-01-01'),
  updatedAt: new Date('2025-01-01'),
  ...overrides,
});

const renderWhere = (mockWhere: jest.Mock) =>
  new PgDialect().sqlToQuery(mockWhere.mock.calls[0][0] as SQL);

const makeItemRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'item-1',
  batchId: 'batch-1',
  imdbId: 'tt0000001',
  tmdbId: null,
  resolvedTmdbId: null,
  mediaType: null,
  title: 'Film A',
  rating: 80,
  state: 'completed',
  status: IMPORT_PENDING_STATUS.PENDING,
  failureReason: null,
  mediaItemId: null,
  createdAt: new Date('2025-01-01'),
  updatedAt: new Date('2025-01-01'),
  ...overrides,
});

describe('DrizzleImportPendingRepository', () => {
  let repository: DrizzleImportPendingRepository;
  let mockDb: any;

  beforeEach(async () => {
    mockDb = {
      insert: jest.fn().mockReturnThis(),
      values: jest.fn().mockReturnThis(),
      returning: jest.fn(),
      select: jest.fn().mockReturnThis(),
      from: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      limit: jest.fn(),
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      transaction: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DrizzleImportPendingRepository,
        { provide: DATABASE_CONNECTION, useValue: mockDb },
      ],
    }).compile();

    repository = module.get<DrizzleImportPendingRepository>(DrizzleImportPendingRepository);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('createBatchWithItems', () => {
    it('calls insert for batch and items within transaction', async () => {
      const batchRow = makeBatchRow();

      // The transaction callback receives a tx object; mock transaction to invoke callback immediately
      mockDb.transaction.mockImplementation(async (cb: (tx: any) => Promise<any>) => {
        const tx = {
          insert: jest.fn().mockReturnThis(),
          values: jest.fn().mockReturnThis(),
          returning: jest.fn().mockResolvedValue([batchRow]),
        };
        return cb(tx);
      });

      const result = await repository.createBatchWithItems(
        { userId: 'user-1', source: 'kinobaza', totalItems: 2 },
        [
          { imdbId: 'tt0000001', tmdbId: null, title: 'Film A', rating: 80, state: 'completed' },
          { imdbId: 'tt0000002', tmdbId: null, title: 'Film B', rating: null, state: 'planned' },
        ],
      );

      expect(mockDb.transaction).toHaveBeenCalledTimes(1);
      expect(result.id).toBe('batch-1');
      expect(result.userId).toBe('user-1');
    });

    it('transaction inserts batch then items (two insert calls on tx)', async () => {
      const batchRow = makeBatchRow();
      const txInsertReturning = jest.fn().mockResolvedValue([batchRow]);

      let insertCallCount = 0;
      const tx = {
        insert: jest.fn().mockImplementation(() => {
          insertCallCount++;
          return {
            values: jest.fn().mockReturnValue(
              // first call (batch): has .returning(); second call (items): no .returning()
              insertCallCount === 1 ? { returning: txInsertReturning } : { returning: undefined },
            ),
          };
        }),
      };

      mockDb.transaction.mockImplementation(async (cb: (tx: any) => Promise<any>) => cb(tx));

      await repository.createBatchWithItems(
        { userId: 'user-1', source: 'kinobaza', totalItems: 1 },
        [{ imdbId: 'tt0000001', tmdbId: null, title: 'Film A', rating: null, state: 'completed' }],
      );

      // insert is called twice: once for batch, once for items
      expect(tx.insert).toHaveBeenCalledTimes(2);
    });
  });

  describe('findRecentBatchesByUser', () => {
    it('queries with userId filter and limit, returning mapped batches', async () => {
      const batchRow = makeBatchRow();
      mockDb.limit.mockResolvedValueOnce([batchRow]);

      const result = await repository.findRecentBatchesByUser('user-1', 5);

      expect(mockDb.select).toHaveBeenCalled();
      expect(mockDb.where).toHaveBeenCalled();
      expect(mockDb.orderBy).toHaveBeenCalled();
      expect(mockDb.limit).toHaveBeenCalledWith(5);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('batch-1');
      expect(result[0].userId).toBe('user-1');
    });

    it('returns empty array when no batches found', async () => {
      mockDb.limit.mockResolvedValueOnce([]);

      const result = await repository.findRecentBatchesByUser('user-1', 10);

      expect(result).toEqual([]);
    });

    it('lists running batches before finished ones, newest first', async () => {
      mockDb.limit.mockResolvedValueOnce([]);

      await repository.findRecentBatchesByUser('user-1', 10);

      const [runningFirst, newestFirst] = mockDb.orderBy.mock.calls[0] as SQL[];
      const { sql: runningSql, params } = new PgDialect().sqlToQuery(runningFirst);
      expect(runningSql).toBe('"import_batches"."status" = $1 desc');
      expect(params).toEqual(['processing']);
      expect(new PgDialect().sqlToQuery(newestFirst).sql).toBe(
        '"import_batches"."created_at" desc',
      );
    });
  });

  describe('updateItemStatus', () => {
    it('updates the correct item with new status and updatedAt', async () => {
      mockDb.where.mockResolvedValueOnce(undefined);

      await repository.updateItemStatus('item-1', {
        status: IMPORT_PENDING_STATUS.DONE,
        resolvedTmdbId: 550,
        mediaType: 'movie',
      });

      expect(mockDb.update).toHaveBeenCalled();
      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          status: IMPORT_PENDING_STATUS.DONE,
          resolvedTmdbId: 550,
          mediaType: 'movie',
          updatedAt: expect.any(Date),
        }),
      );
      expect(mockDb.where).toHaveBeenCalled();
    });

    it('includes failureReason when provided', async () => {
      mockDb.where.mockResolvedValueOnce(undefined);

      await repository.updateItemStatus('item-1', {
        status: IMPORT_PENDING_STATUS.FAILED,
        failureReason: 'tmdb_not_found',
      });

      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          status: IMPORT_PENDING_STATUS.FAILED,
          failureReason: 'tmdb_not_found',
        }),
      );
    });
  });

  describe('updateBatchCountersAtomic', () => {
    it('executes atomic SQL update with correct batch ID and returns mapped batch', async () => {
      const batchRow = makeBatchRow({
        completedCount: 3,
        failedCount: 1,
        status: IMPORT_BATCH_STATUS.COMPLETED,
      });
      mockDb.returning.mockResolvedValueOnce([batchRow]);

      const result = await repository.updateBatchCountersAtomic('batch-1');

      expect(mockDb.update).toHaveBeenCalled();
      expect(mockDb.set).toHaveBeenCalled();
      expect(mockDb.where).toHaveBeenCalled();
      expect(mockDb.returning).toHaveBeenCalled();
      expect(result).toMatchObject({
        completedCount: 3,
        failedCount: 1,
        status: IMPORT_BATCH_STATUS.COMPLETED,
      });
    });
  });

  describe('findItemsByResolvedTmdb', () => {
    it('filters by tmdbId, mediaType, and status and returns mapped items', async () => {
      const itemRow = makeItemRow({
        resolvedTmdbId: 550,
        mediaType: 'movie',
        status: IMPORT_PENDING_STATUS.LINKING,
      });
      mockDb.where.mockResolvedValueOnce([itemRow]);

      const result = await repository.findItemsByResolvedTmdb(
        550,
        'movie',
        IMPORT_PENDING_STATUS.LINKING,
      );

      expect(mockDb.select).toHaveBeenCalled();
      expect(mockDb.where).toHaveBeenCalled();
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('item-1');
      expect(result[0].resolvedTmdbId).toBe(550);
      expect(result[0].mediaType).toBe('movie');
    });

    it('returns empty array when no matching items found', async () => {
      mockDb.where.mockResolvedValueOnce([]);

      const result = await repository.findItemsByResolvedTmdb(
        9999,
        'show',
        IMPORT_PENDING_STATUS.LINKING,
      );

      expect(result).toEqual([]);
    });
  });

  describe('transitionItemStatus', () => {
    it('updates only while the item is still in the expected status', async () => {
      mockDb.returning.mockResolvedValueOnce([{ id: 'item-1' }]);

      const transitioned = await repository.transitionItemStatus(
        'item-1',
        IMPORT_PENDING_STATUS.INGESTING,
        { status: IMPORT_PENDING_STATUS.DONE, mediaItemId: 'media-1' },
      );

      expect(transitioned).toBe(true);
      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({ status: IMPORT_PENDING_STATUS.DONE, mediaItemId: 'media-1' }),
      );
      const { sql, params } = renderWhere(mockDb.where);
      expect(sql).toContain('"status" = $');
      expect(params).toEqual(['item-1', IMPORT_PENDING_STATUS.INGESTING]);
    });

    it('returns false when another writer already moved the item on', async () => {
      mockDb.returning.mockResolvedValueOnce([]);

      const transitioned = await repository.transitionItemStatus(
        'item-1',
        IMPORT_PENDING_STATUS.INGESTING,
        { status: IMPORT_PENDING_STATUS.DONE },
      );

      expect(transitioned).toBe(false);
    });
  });

  describe('findLinkableWithReadyMedia', () => {
    it('selects old INGESTING and stale LINKING items joined to READY media, bounded', async () => {
      const ingestingBefore = new Date('2025-01-01T00:00:00.000Z');
      const staleLinkingBefore = new Date('2024-12-31T23:52:00.000Z');
      const itemRow = makeItemRow({
        resolvedTmdbId: 550,
        mediaType: 'movie',
        status: IMPORT_PENDING_STATUS.INGESTING,
      });
      mockDb.limit.mockResolvedValueOnce([{ item: itemRow, mediaItemId: 'media-1' }]);

      const result = await repository.findLinkableWithReadyMedia({
        ingestingBefore,
        staleLinkingBefore,
        limit: 200,
      });

      expect(mockDb.innerJoin).toHaveBeenCalled();
      expect(mockDb.limit).toHaveBeenCalledWith(200);
      const { params } = renderWhere(mockDb.where);
      expect(params).toEqual([
        IMPORT_PENDING_STATUS.INGESTING,
        ingestingBefore.toISOString(),
        IMPORT_PENDING_STATUS.LINKING,
        staleLinkingBefore.toISOString(),
      ]);
      expect(result).toEqual([
        {
          item: expect.objectContaining({ id: 'item-1', resolvedTmdbId: 550 }),
          mediaItemId: 'media-1',
        },
      ]);
    });
  });

  describe('claimForLinking', () => {
    const staleLinkingBefore = new Date('2025-01-01T00:00:00.000Z');

    it('moves an INGESTING or stale LINKING item to LINKING', async () => {
      mockDb.returning.mockResolvedValueOnce([{ id: 'item-1' }]);

      await expect(repository.claimForLinking('item-1', staleLinkingBefore)).resolves.toBe(true);

      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({ status: IMPORT_PENDING_STATUS.LINKING }),
      );
      const { params } = renderWhere(mockDb.where);
      expect(params).toEqual([
        'item-1',
        IMPORT_PENDING_STATUS.INGESTING,
        IMPORT_PENDING_STATUS.LINKING,
        staleLinkingBefore.toISOString(),
      ]);
    });

    it('returns false when another linker holds a fresh claim or the item moved on', async () => {
      mockDb.returning.mockResolvedValueOnce([]);

      await expect(repository.claimForLinking('item-1', staleLinkingBefore)).resolves.toBe(false);
    });
  });

  describe('failIngestingUpdatedBefore', () => {
    it('fails timed-out INGESTING items with ingest_failed and returns their batch ids', async () => {
      const before = new Date('2025-01-01T00:00:00.000Z');
      mockDb.limit.mockReturnValueOnce(sql`select 'item-1'`);
      mockDb.returning.mockResolvedValueOnce([{ batchId: 'batch-1' }, { batchId: 'batch-2' }]);

      const batchIds = await repository.failIngestingUpdatedBefore(before, 200);

      expect(batchIds).toEqual(['batch-1', 'batch-2']);
      expect(mockDb.limit).toHaveBeenCalledWith(200);
      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          status: IMPORT_PENDING_STATUS.FAILED,
          failureReason: 'ingest_failed',
        }),
      );
      const update = new PgDialect().sqlToQuery(mockDb.where.mock.calls.at(-1)[0] as SQL);
      expect(update.params).toContain(IMPORT_PENDING_STATUS.INGESTING);
    });
  });

  describe('cancelBatch', () => {
    it('leaves items that are being linked right now untouched', async () => {
      const tx = {
        update: jest.fn().mockReturnThis(),
        set: jest.fn().mockReturnThis(),
        where: jest.fn().mockResolvedValue(undefined),
      };
      mockDb.transaction.mockImplementation(async (cb: (t: typeof tx) => Promise<void>) => cb(tx));

      await repository.cancelBatch('batch-1');

      const { params } = new PgDialect().sqlToQuery(tx.where.mock.calls[0][0] as SQL);
      expect(params).toEqual([
        'batch-1',
        IMPORT_PENDING_STATUS.DONE,
        IMPORT_PENDING_STATUS.FAILED,
        IMPORT_PENDING_STATUS.LINKING,
      ]);
    });
  });
});
