import { HttpStatus } from '@nestjs/common';

import { type IClockPort } from '@/modules/shared/clock';

import { type ImportPendingItem } from '../domain/entities/import-pending-item';
import { type ITmdbResolverPort } from '../domain/ports/tmdb-resolver.port';
import { type IImportPendingRepository } from '../domain/repositories/import-pending.repository.interface';
import { type IImportReviewRepository } from '../domain/repositories/import-review.repository.interface';

import { type EpisodeProgressService } from './episode-progress.service';
import { ImportReviewService } from './import-review.service';
import { type ResolveImportItemPipeline } from './pipelines/resolve-import-item.pipeline';
import { ImportCompletionService } from './import-completion.service';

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

const show = (id: string, overrides: Partial<ImportPendingItem> = {}) =>
  makeItem({
    id,
    status: 'done',
    failureReason: null,
    mediaType: 'show',
    mediaItemId: `media-${id}`,
    ...overrides,
  });

describe('ImportReviewService', () => {
  let reviewRepo: jest.Mocked<IImportReviewRepository>;
  let pendingRepo: jest.Mocked<Pick<IImportPendingRepository, 'updateBatchCountersAtomic'>>;
  let tmdbResolver: jest.Mocked<Pick<ITmdbResolverPort, 'checkExists' | 'searchCandidates'>>;
  let resolveImportItem: jest.Mocked<Pick<ResolveImportItemPipeline, 'ingestResolved'>>;
  let episodeProgress: jest.Mocked<Pick<EpisodeProgressService, 'markAllAiredWatched'>>;
  let service: ImportReviewService;

  beforeEach(() => {
    reviewRepo = {
      findForUser: jest.fn(),
      findSummary: jest
        .fn()
        .mockResolvedValue({ missingTitles: 37, showsWithoutProgress: 0, hintDismissed: false }),
      dismissHint: jest.fn().mockResolvedValue(undefined),
      findOwnedItems: jest.fn().mockResolvedValue([makeItem()]),
      markReviewedWithDuplicates: jest.fn().mockResolvedValue(['item-1', 'item-2']),
      clearReviewed: jest.fn().mockResolvedValue(undefined),
    };
    pendingRepo = { updateBatchCountersAtomic: jest.fn().mockResolvedValue(null) };
    tmdbResolver = {
      checkExists: jest.fn().mockResolvedValue(true),
      searchCandidates: jest.fn().mockResolvedValue([]),
    };
    resolveImportItem = { ingestResolved: jest.fn().mockResolvedValue(true) };
    episodeProgress = { markAllAiredWatched: jest.fn().mockResolvedValue(10) };
    const clock: IClockPort = { now: () => NOW };
    service = new ImportReviewService(
      reviewRepo,
      tmdbResolver as unknown as ITmdbResolverPort,
      resolveImportItem as unknown as ResolveImportItemPipeline,
      episodeProgress as unknown as EpisodeProgressService,
      clock,
      {
        refreshBatchAndSettle: (batchId: string) => pendingRepo.updateBatchCountersAtomic(batchId),
      } as unknown as ImportCompletionService,
    );
  });

  describe('hint on the watched list', () => {
    it('returns how much still waits and whether the user closed the hint', async () => {
      await expect(service.getSummary('user-1')).resolves.toEqual({
        missingTitles: 37,
        showsWithoutProgress: 0,
        hintDismissed: false,
      });
      expect(reviewRepo.findSummary).toHaveBeenCalledWith('user-1');
    });

    it('remembers when the user closed the hint', async () => {
      await service.dismissHint('user-1');
      expect(reviewRepo.dismissHint).toHaveBeenCalledWith('user-1', NOW);
    });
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

    it('puts titles from the year in the file first', async () => {
      const candidate = (tmdbId: number, year: number | null) => ({
        tmdbId,
        type: 'show' as const,
        title: 't',
        originalTitle: null,
        year,
        posterPath: null,
      });
      tmdbResolver.searchCandidates.mockResolvedValue([
        candidate(1, 2026),
        candidate(2, null),
        candidate(3, 2024),
      ]);

      const result = await service.findCandidates('user-1', 'item-1');

      expect(result.map((c) => c.tmdbId)).toEqual([3, 1, 2]);
    });

    it('searches what the user typed across movies and shows', async () => {
      await service.findCandidates('user-1', 'item-1', '  Королева сліз  ');
      expect(tmdbResolver.searchCandidates).toHaveBeenCalledWith({
        title: 'Королева сліз',
        type: null,
        limit: 6,
      });
    });

    it('does not reveal an item the user does not own', async () => {
      reviewRepo.findOwnedItems.mockResolvedValue([]);
      await expect(service.findCandidates('user-1', 'item-1')).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
      });
      expect(tmdbResolver.searchCandidates).not.toHaveBeenCalled();
    });
  });

  describe('match', () => {
    const media = { tmdbId: 209867, type: 'show' as const };

    it('claims the item and its duplicates before ingesting the chosen title', async () => {
      await service.match('user-1', 'item-1', media);

      expect(reviewRepo.markReviewedWithDuplicates).toHaveBeenCalledWith('user-1', 'item-1', NOW);
      expect(resolveImportItem.ingestResolved).toHaveBeenCalledWith('item-1', media);
      expect(reviewRepo.markReviewedWithDuplicates.mock.invocationCallOrder[0]).toBeLessThan(
        resolveImportItem.ingestResolved.mock.invocationCallOrder[0],
      );
      expect(pendingRepo.updateBatchCountersAtomic).toHaveBeenCalledWith('batch-1');
    });

    it('refuses an item that is not a missing title waiting for review', async () => {
      reviewRepo.findOwnedItems.mockResolvedValue([makeItem({ reviewedAt: NOW })]);
      await expect(service.match('user-1', 'item-1', media)).rejects.toMatchObject({
        status: HttpStatus.CONFLICT,
      });
      reviewRepo.findOwnedItems.mockResolvedValue([show('item-1')]);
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
      expect(reviewRepo.markReviewedWithDuplicates).not.toHaveBeenCalled();
    });

    it('loses a race to a concurrent call without ingesting twice', async () => {
      reviewRepo.markReviewedWithDuplicates.mockResolvedValue([]);
      await expect(service.match('user-1', 'item-1', media)).rejects.toMatchObject({
        status: HttpStatus.CONFLICT,
      });
      expect(resolveImportItem.ingestResolved).not.toHaveBeenCalled();
    });

    it('puts the item and its duplicates back on the list when ingestion cannot start', async () => {
      resolveImportItem.ingestResolved.mockRejectedValue(new Error('redis down'));
      await expect(service.match('user-1', 'item-1', media)).rejects.toThrow('redis down');

      expect(reviewRepo.clearReviewed).toHaveBeenCalledWith(['item-1', 'item-2']);
      expect(pendingRepo.updateBatchCountersAtomic).not.toHaveBeenCalled();
    });
  });

  describe('dismiss', () => {
    it('takes a missing title and its duplicates off the list', async () => {
      await service.dismiss('user-1', 'item-1');
      expect(reviewRepo.markReviewedWithDuplicates).toHaveBeenCalledWith('user-1', 'item-1', NOW);
    });

    it('takes a show without progress off the list', async () => {
      reviewRepo.findOwnedItems.mockResolvedValue([show('item-1')]);
      await service.dismiss('user-1', 'item-1');
      expect(reviewRepo.markReviewedWithDuplicates).toHaveBeenCalled();
    });

    it('refuses an item that is not waiting for review', async () => {
      reviewRepo.findOwnedItems.mockResolvedValue([makeItem({ status: 'ingesting' })]);
      await expect(service.dismiss('user-1', 'item-1')).rejects.toMatchObject({
        status: HttpStatus.CONFLICT,
      });
      expect(reviewRepo.markReviewedWithDuplicates).not.toHaveBeenCalled();
    });

    it('does not touch an item the user does not own', async () => {
      reviewRepo.findOwnedItems.mockResolvedValue([]);
      await expect(service.dismiss('user-1', 'item-1')).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
      });
      expect(reviewRepo.markReviewedWithDuplicates).not.toHaveBeenCalled();
    });
  });

  describe('markShowsWatched', () => {
    it('marks every aired episode of each show and takes it off the list', async () => {
      reviewRepo.findOwnedItems.mockResolvedValue([show('s1'), show('s2')]);

      const outcome = await service.markShowsWatched('user-1', ['s1', 's2', 's1']);

      expect(reviewRepo.findOwnedItems).toHaveBeenCalledWith('user-1', ['s1', 's2']);
      expect(outcome).toEqual({ shows: 2, episodes: 20 });
      expect(episodeProgress.markAllAiredWatched).toHaveBeenCalledWith('user-1', 'media-s1');
      expect(episodeProgress.markAllAiredWatched).toHaveBeenCalledWith('user-1', 'media-s2');
      expect(reviewRepo.markReviewedWithDuplicates).toHaveBeenCalledTimes(2);
    });

    it('skips items that are not shows waiting for progress', async () => {
      reviewRepo.findOwnedItems.mockResolvedValue([
        show('reviewed', { reviewedAt: NOW }),
        show('movie', { mediaType: 'movie' }),
      ]);

      await expect(service.markShowsWatched('user-1', ['reviewed', 'movie'])).resolves.toEqual({
        shows: 0,
        episodes: 0,
      });
      expect(episodeProgress.markAllAiredWatched).not.toHaveBeenCalled();
    });

    it('changes nothing when any of the items is not the user’s', async () => {
      reviewRepo.findOwnedItems.mockResolvedValue([show('s1')]);
      await expect(service.markShowsWatched('user-1', ['s1', 'foreign'])).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
      });
      expect(episodeProgress.markAllAiredWatched).not.toHaveBeenCalled();
    });
  });
});
