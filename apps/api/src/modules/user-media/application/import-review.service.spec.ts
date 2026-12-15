import { HttpStatus } from '@nestjs/common';

import { type IClockPort } from '@/modules/shared/clock';

import { type ImportBatch } from '../domain/entities/import-batch';
import { type ImportPendingItem } from '../domain/entities/import-pending-item';
import { type ITmdbResolverPort } from '../domain/ports/tmdb-resolver.port';
import { type IImportPendingRepository } from '../domain/repositories/import-pending.repository.interface';
import { type IImportReviewRepository } from '../domain/repositories/import-review.repository.interface';

import { type EpisodeProgressService } from './episode-progress.service';
import { ImportReviewService } from './import-review.service';
import { type ResolveImportItemPipeline } from './pipelines/resolve-import-item.pipeline';

const NOW = new Date('2026-12-15T12:00:00Z');

function makeItem(overrides: Partial<ImportPendingItem> = {}): ImportPendingItem {
  return {
    id: 'item-1',
    batchId: 'batch-1',
    imdbId: null,
    tmdbId: null,
    resolvedTmdbId: null,
    mediaType: null,
    title: 'Королева сліз',
    searchTitle: 'Queen of Tears',
    year: 2024,
    typeHint: 'show',
    yearSource: 'release',
    rating: 90,
    state: 'completed',
    notes: null,
    episodes: null,
    status: 'failed',
    failureReason: 'tmdb_not_found',
    mediaItemId: null,
    reviewedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

const batch = { id: 'batch-1', userId: 'user-1' } as ImportBatch;

describe('ImportReviewService', () => {
  let reviewRepo: jest.Mocked<IImportReviewRepository>;
  let pendingRepo: jest.Mocked<
    Pick<
      IImportPendingRepository,
      'findById' | 'findBatchById' | 'transitionItemStatus' | 'updateBatchCountersAtomic'
    >
  >;
  let tmdbResolver: jest.Mocked<Pick<ITmdbResolverPort, 'checkExists' | 'searchCandidates'>>;
  let resolveImportItem: jest.Mocked<Pick<ResolveImportItemPipeline, 'ingestResolved'>>;
  let episodeProgress: jest.Mocked<Pick<EpisodeProgressService, 'markAllAiredWatched'>>;
  let service: ImportReviewService;

  beforeEach(() => {
    reviewRepo = {
      findForUser: jest.fn(),
      markReviewedWithDuplicates: jest.fn().mockResolvedValue(1),
      reopenFailedItem: jest.fn().mockResolvedValue(true),
    };
    pendingRepo = {
      findById: jest.fn().mockResolvedValue(makeItem()),
      findBatchById: jest.fn().mockResolvedValue(batch),
      transitionItemStatus: jest.fn().mockResolvedValue(true),
      updateBatchCountersAtomic: jest.fn().mockResolvedValue(null),
    };
    tmdbResolver = {
      checkExists: jest.fn().mockResolvedValue(true),
      searchCandidates: jest.fn().mockResolvedValue([]),
    };
    resolveImportItem = { ingestResolved: jest.fn().mockResolvedValue(undefined) };
    episodeProgress = { markAllAiredWatched: jest.fn().mockResolvedValue(10) };
    const clock: IClockPort = { now: () => NOW };
    service = new ImportReviewService(
      reviewRepo,
      pendingRepo as unknown as IImportPendingRepository,
      tmdbResolver as unknown as ITmdbResolverPort,
      resolveImportItem as unknown as ResolveImportItemPipeline,
      episodeProgress as unknown as EpisodeProgressService,
      clock,
    );
  });

  describe('findCandidates', () => {
    it('searches the title from the file within its type', async () => {
      await service.findCandidates('user-1', 'item-1');
      expect(tmdbResolver.searchCandidates).toHaveBeenCalledWith({
        title: 'Queen of Tears',
        type: 'show',
        limit: 6,
      });
    });

    it('searches what the user typed across movies and shows', async () => {
      await service.findCandidates('user-1', 'item-1', '  Королева сліз  ');
      expect(tmdbResolver.searchCandidates).toHaveBeenCalledWith({
        title: 'Королева сліз',
        type: null,
        limit: 6,
      });
    });

    it('does not reveal another user’s item', async () => {
      pendingRepo.findBatchById.mockResolvedValue({ ...batch, userId: 'user-2' });
      await expect(service.findCandidates('user-1', 'item-1')).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
      });
      expect(tmdbResolver.searchCandidates).not.toHaveBeenCalled();
    });
  });

  describe('match', () => {
    const media = { tmdbId: 209867, type: 'show' as const };

    it('reopens the item, ingests the chosen title, then marks it and its duplicates reviewed', async () => {
      await service.match('user-1', 'item-1', media);

      expect(reviewRepo.reopenFailedItem).toHaveBeenCalledWith('item-1');
      expect(resolveImportItem.ingestResolved).toHaveBeenCalledWith('item-1', media);
      expect(reviewRepo.markReviewedWithDuplicates).toHaveBeenCalledWith('user-1', 'item-1', NOW);
      expect(pendingRepo.updateBatchCountersAtomic).toHaveBeenCalledWith('batch-1');
    });

    it('refuses an item that was already reviewed or found', async () => {
      pendingRepo.findById.mockResolvedValue(makeItem({ reviewedAt: NOW }));
      await expect(service.match('user-1', 'item-1', media)).rejects.toMatchObject({
        status: HttpStatus.CONFLICT,
      });
      pendingRepo.findById.mockResolvedValue(makeItem({ status: 'done' }));
      await expect(service.match('user-1', 'item-1', media)).rejects.toMatchObject({
        status: HttpStatus.CONFLICT,
      });
      expect(resolveImportItem.ingestResolved).not.toHaveBeenCalled();
    });

    it('refuses a title TMDB does not have', async () => {
      tmdbResolver.checkExists.mockResolvedValue(false);
      await expect(service.match('user-1', 'item-1', media)).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
      });
      expect(reviewRepo.reopenFailedItem).not.toHaveBeenCalled();
    });

    it('loses a race to a concurrent match without ingesting twice', async () => {
      reviewRepo.reopenFailedItem.mockResolvedValue(false);
      await expect(service.match('user-1', 'item-1', media)).rejects.toMatchObject({
        status: HttpStatus.CONFLICT,
      });
      expect(resolveImportItem.ingestResolved).not.toHaveBeenCalled();
    });

    it('puts the item back on the list when ingestion cannot be queued', async () => {
      resolveImportItem.ingestResolved.mockRejectedValue(new Error('redis down'));
      await expect(service.match('user-1', 'item-1', media)).rejects.toThrow('redis down');

      expect(pendingRepo.transitionItemStatus).toHaveBeenCalledWith('item-1', 'resolving', {
        status: 'failed',
        failureReason: 'ingest_failed',
      });
      expect(reviewRepo.markReviewedWithDuplicates).not.toHaveBeenCalled();
    });
  });

  describe('dismiss', () => {
    it('marks the item and its duplicates reviewed', async () => {
      await service.dismiss('user-1', 'item-1');
      expect(reviewRepo.markReviewedWithDuplicates).toHaveBeenCalledWith('user-1', 'item-1', NOW);
    });

    it('does not touch another user’s item', async () => {
      pendingRepo.findById.mockResolvedValue(null);
      await expect(service.dismiss('user-1', 'item-1')).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
      });
      expect(reviewRepo.markReviewedWithDuplicates).not.toHaveBeenCalled();
    });
  });

  describe('markShowsWatched', () => {
    const show = (id: string, overrides: Partial<ImportPendingItem> = {}) =>
      makeItem({
        id,
        status: 'done',
        failureReason: null,
        mediaType: 'show',
        mediaItemId: `media-${id}`,
        ...overrides,
      });

    it('marks every aired episode of each show and takes it off the list', async () => {
      pendingRepo.findById.mockImplementation(async (id: string) => show(id));

      const outcome = await service.markShowsWatched('user-1', ['s1', 's2', 's1']);

      expect(outcome).toEqual({ shows: 2, episodes: 20 });
      expect(episodeProgress.markAllAiredWatched).toHaveBeenCalledWith('user-1', 'media-s1');
      expect(episodeProgress.markAllAiredWatched).toHaveBeenCalledWith('user-1', 'media-s2');
      expect(reviewRepo.markReviewedWithDuplicates).toHaveBeenCalledTimes(2);
    });

    it('skips items that are not shows waiting for progress', async () => {
      pendingRepo.findById.mockImplementation(async (id: string) =>
        id === 'reviewed' ? show(id, { reviewedAt: NOW }) : show(id, { mediaType: 'movie' }),
      );

      await expect(service.markShowsWatched('user-1', ['reviewed', 'movie'])).resolves.toEqual({
        shows: 0,
        episodes: 0,
      });
      expect(episodeProgress.markAllAiredWatched).not.toHaveBeenCalled();
    });

    it('refuses items of another user', async () => {
      pendingRepo.findBatchById.mockResolvedValue({ ...batch, userId: 'user-2' });
      await expect(service.markShowsWatched('user-1', ['s1'])).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
      });
    });
  });
});
