import { type SavedItemsService } from '@/modules/user-actions/application/saved-items.service';
import { type IMediaLookupPort } from '../domain/ports/media-lookup.port';
import { type IUserMediaStateRepository } from '../domain/repositories/user-media-state.repository.interface';

import { UserMediaRatingsImportedEvent } from '../domain/events/user-media-ratings-imported.event';

import { ImportMediaService } from './import-media.service';
import { ImportPendingService } from './import-pending.service';

const NOW = new Date('2026-12-27T12:00:00.000Z');

describe('ImportMediaService', () => {
  let episodeProgress: { markImportedEpisodes: jest.Mock };
  let mediaLookup: jest.Mocked<IMediaLookupPort>;
  let repo: jest.Mocked<Pick<IUserMediaStateRepository, 'bulkImport'>>;
  let importPendingService: jest.Mocked<Pick<ImportPendingService, 'createPendingBatches'>>;
  let savedItemsService: jest.Mocked<Pick<SavedItemsService, 'saveItem'>>;
  let service: ImportMediaService;

  let eventEmitter: { emitAsync: jest.Mock };

  beforeEach(() => {
    mediaLookup = {
      findManyByImdbIds: jest.fn(),
      findManyByTmdbIds: jest.fn(),
      findReadyIdByTmdbId: jest.fn(),
      findTypeById: jest.fn(),
    };

    repo = {
      bulkImport: jest.fn(),
    };

    importPendingService = {
      createPendingBatches: jest.fn().mockResolvedValue([{ id: 'batch-1', totalItems: 0 }]),
    };

    savedItemsService = {
      saveItem: jest.fn().mockResolvedValue({}),
    };

    episodeProgress = { markImportedEpisodes: jest.fn().mockResolvedValue(0) };
    eventEmitter = { emitAsync: jest.fn().mockResolvedValue([]) };
    service = new ImportMediaService(
      mediaLookup as any,
      repo as any,
      importPendingService as any,
      savedItemsService as any,
      episodeProgress as any,
      eventEmitter as any,
      { now: () => NOW },
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('community ratings', () => {
    const importTitles = (...ratings: Array<number | null>) => {
      mediaLookup.findManyByImdbIds.mockResolvedValue(
        ratings.map((_, index) => ({ id: `media-${index}`, imdbId: `tt${index}`, type: 'movie' })),
      );
      mediaLookup.findManyByTmdbIds.mockResolvedValue([]);
      repo.bulkImport.mockResolvedValue({
        imported: ratings.length,
        skipped: 0,
        plannedMediaItemIds: [],
      });
      return service.import({
        userId: 'user-1',
        source: 'kinobaza',
        overwriteExisting: false,
        items: ratings.map((rating, index) => ({
          imdbId: `tt${index}`,
          rating: rating ?? undefined,
          state: 'completed' as const,
        })),
      });
    };

    it('announces the rated titles once, after they are saved', async () => {
      await importTitles(80, null, 60);

      expect(eventEmitter.emitAsync.mock.calls).toEqual([
        [
          UserMediaRatingsImportedEvent.eventName,
          new UserMediaRatingsImportedEvent(['media-0', 'media-2']),
        ],
      ]);
      expect(repo.bulkImport.mock.invocationCallOrder[0]).toBeLessThan(
        eventEmitter.emitAsync.mock.invocationCallOrder[0],
      );
    });

    it('announces the rated titles even when a later batch fails', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([
        { id: 'media-0', imdbId: 'tt0', type: 'movie' },
      ]);
      repo.bulkImport.mockRejectedValue(new Error('second batch failed'));

      await expect(
        service.import({
          userId: 'user-1',
          source: 'kinobaza',
          overwriteExisting: false,
          items: [{ imdbId: 'tt0', rating: 80, state: 'completed' }],
        }),
      ).rejects.toThrow('second batch failed');
      expect(eventEmitter.emitAsync).toHaveBeenCalledTimes(1);
    });

    it('stays quiet when nothing in the file is rated', async () => {
      await importTitles(null);

      expect(eventEmitter.emitAsync).not.toHaveBeenCalled();
    });
  });

  describe('all items matched by IMDB ID', () => {
    it('imports all items and reports correct counts', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([
        { id: 'media-1', imdbId: 'tt0000001', type: 'movie' },
        { id: 'media-2', imdbId: 'tt0000002', type: 'movie' },
      ]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([]);
      repo.bulkImport.mockResolvedValue({ imported: 2, skipped: 0, plannedMediaItemIds: [] });

      const result = await service.import({
        userId: 'user-1',
        source: 'kinobaza',
        items: [
          { imdbId: 'tt0000001', state: 'completed', rating: 80, title: 'Film A' },
          { imdbId: 'tt0000002', state: 'planned', rating: null, title: 'Film B' },
        ],
        overwriteExisting: false,
      });

      expect(result.imported).toBe(2);
      expect(result.skipped).toBe(0);
      expect(result.notFound).toBe(0);
      expect(repo.bulkImport).toHaveBeenCalledWith(
        'user-1',
        expect.arrayContaining([
          expect.objectContaining({ mediaItemId: 'media-1', state: 'completed', rating: 80 }),
          expect.objectContaining({ mediaItemId: 'media-2', state: 'planned', rating: null }),
        ]),
        false,
      );
    });
  });

  describe('all items unmatched', () => {
    it('reports all as notFound and does not call bulkImport', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([]);

      const result = await service.import({
        userId: 'user-1',
        source: 'kinobaza',
        items: [
          { imdbId: 'tt9999999', state: 'completed', title: 'Unknown Film' },
          { imdbId: 'tt8888888', state: 'planned', title: 'Another Unknown' },
        ],
        overwriteExisting: false,
      });

      expect(result.notFound).toBe(2);
      expect(result.imported).toBe(0);
      expect(result.details.notFound).toHaveLength(2);
      expect(repo.bulkImport).not.toHaveBeenCalled();
    });
  });

  describe('mix of matched and unmatched', () => {
    it('reports correct split across imported and notFound', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([
        { id: 'media-1', imdbId: 'tt0000001', type: 'movie' },
      ]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([]);
      repo.bulkImport.mockResolvedValue({ imported: 1, skipped: 0, plannedMediaItemIds: [] });

      const result = await service.import({
        userId: 'user-1',
        source: 'kinobaza',
        items: [
          { imdbId: 'tt0000001', state: 'completed', title: 'Found Film' },
          { imdbId: 'tt9999999', state: 'planned', title: 'Missing Film' },
        ],
        overwriteExisting: false,
      });

      expect(result.imported).toBe(1);
      expect(result.notFound).toBe(1);
    });
  });

  describe('TMDB fallback', () => {
    it('uses TMDB ID when IMDB ID is absent', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([
        { id: 'media-5', tmdbId: 550, type: 'movie' },
      ]);
      repo.bulkImport.mockResolvedValue({ imported: 1, skipped: 0, plannedMediaItemIds: [] });

      const result = await service.import({
        userId: 'user-1',
        source: 'kinobaza',
        items: [{ tmdbId: 550, state: 'completed', title: 'Fight Club' }],
        overwriteExisting: false,
      });

      expect(result.imported).toBe(1);
      expect(result.notFound).toBe(0);
      expect(repo.bulkImport).toHaveBeenCalledWith(
        'user-1',
        [expect.objectContaining({ mediaItemId: 'media-5' })],
        false,
      );
    });
  });

  describe('overwrite: false — existing items skipped by DB', () => {
    it('reports repo-level skipped count correctly', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([
        { id: 'media-1', imdbId: 'tt0000001', type: 'movie' },
        { id: 'media-2', imdbId: 'tt0000002', type: 'movie' },
      ]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([]);
      // DB skips 1 because it already exists
      repo.bulkImport.mockResolvedValue({ imported: 1, skipped: 1, plannedMediaItemIds: [] });

      const result = await service.import({
        userId: 'user-1',
        source: 'kinobaza',
        items: [
          { imdbId: 'tt0000001', state: 'completed', rating: 80 },
          { imdbId: 'tt0000002', state: 'planned', rating: null },
        ],
        overwriteExisting: false,
      });

      expect(result.imported).toBe(1);
      expect(result.skipped).toBe(1);
      expect(repo.bulkImport).toHaveBeenCalledWith(expect.any(String), expect.any(Array), false);
    });
  });

  describe('overwrite: true', () => {
    it('passes overwrite flag to repo', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([
        { id: 'media-1', imdbId: 'tt0000001', type: 'movie' },
      ]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([]);
      repo.bulkImport.mockResolvedValue({ imported: 1, skipped: 0, plannedMediaItemIds: [] });

      await service.import({
        userId: 'user-1',
        source: 'kinobaza',
        items: [{ imdbId: 'tt0000001', state: 'completed', rating: 90 }],
        overwriteExisting: true,
      });

      expect(repo.bulkImport).toHaveBeenCalledWith(expect.any(String), expect.any(Array), true);
    });
  });

  describe('duplicate IMDB IDs in input', () => {
    it('deduplicates entries — last occurrence wins', async () => {
      // Both entries have the same IMDB ID; last one (rating: 90, completed) wins
      mediaLookup.findManyByImdbIds.mockResolvedValue([
        { id: 'media-1', imdbId: 'tt0000001', type: 'movie' },
      ]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([]);
      repo.bulkImport.mockResolvedValue({ imported: 1, skipped: 0, plannedMediaItemIds: [] });

      const result = await service.import({
        userId: 'user-1',
        source: 'kinobaza',
        items: [
          { imdbId: 'tt0000001', state: 'planned', rating: null, title: 'First occurrence' },
          { imdbId: 'tt0000001', state: 'completed', rating: 90, title: 'Duplicate — last wins' },
        ],
        overwriteExisting: false,
      });

      expect(mediaLookup.findManyByImdbIds).toHaveBeenCalledWith(['tt0000001']);

      expect(repo.bulkImport).toHaveBeenCalledWith(
        'user-1',
        [expect.objectContaining({ mediaItemId: 'media-1', state: 'completed', rating: 90 })],
        false,
      );
      expect(result.imported).toBe(1);
      expect(result.notFound).toBe(0);
    });
  });

  describe('items with no identifiers', () => {
    it('reports items with neither imdbId nor tmdbId as notFound', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([]);
      repo.bulkImport.mockResolvedValue({ imported: 0, skipped: 0, plannedMediaItemIds: [] });

      const result = await service.import({
        userId: 'user-1',
        source: 'kinobaza',
        items: [{ state: 'completed', title: 'No IDs Film' }],
        overwriteExisting: false,
      });

      expect(result.notFound).toBe(1);
      expect(result.details.notFound[0].title).toBe('No IDs Film');
    });
  });

  describe('notes and watched episodes', () => {
    it('stores notes and marks the episodes of titles matched by id', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([
        { id: 'media-1', imdbId: 'tt0000001', type: 'show' },
      ]);
      repo.bulkImport.mockResolvedValue({ imported: 1, skipped: 0, plannedMediaItemIds: [] });
      const episodes = [{ season: 1, episode: 1 }];

      await service.import({
        userId: 'user-1',
        source: 'kinorium',
        items: [{ imdbId: 'tt0000001', state: 'watching', notes: 'Нотатка', episodes }],
        overwriteExisting: false,
      });

      expect(repo.bulkImport).toHaveBeenCalledWith(
        'user-1',
        [
          {
            mediaItemId: 'media-1',
            state: 'watching',
            rating: null,
            notes: 'Нотатка',
            watchedAt: null,
          },
        ],
        false,
      );
      expect(episodeProgress.markImportedEpisodes).toHaveBeenCalledWith(
        'user-1',
        'media-1',
        episodes,
      );
    });

    it('keeps notes and episodes of an earlier entry that resolves to the same title', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([
        { id: 'media-1', imdbId: 'tt0000001', type: 'show' },
      ]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([
        { id: 'media-1', tmdbId: 1399, type: 'show' },
      ]);
      repo.bulkImport.mockResolvedValue({ imported: 1, skipped: 0, plannedMediaItemIds: [] });

      await service.import({
        userId: 'user-1',
        source: 'kinorium',
        items: [
          {
            imdbId: 'tt0000001',
            state: 'watching',
            notes: 'Нотатка',
            episodes: [{ season: 1, episode: 1 }],
          },
          { tmdbId: 1399, state: 'completed', rating: 90, episodes: [{ season: 1, episode: 2 }] },
        ],
        overwriteExisting: false,
      });

      expect(repo.bulkImport).toHaveBeenCalledWith(
        'user-1',
        [
          {
            mediaItemId: 'media-1',
            state: 'completed',
            rating: 90,
            notes: 'Нотатка',
            watchedAt: null,
          },
        ],
        false,
      );
      expect(episodeProgress.markImportedEpisodes).toHaveBeenCalledWith('user-1', 'media-1', [
        { season: 1, episode: 1 },
        { season: 1, episode: 2 },
      ]);
    });

    it('dates the viewing by the last watched episode in the file', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([
        { id: 'media-1', imdbId: 'tt0000001', type: 'show' },
      ]);
      repo.bulkImport.mockResolvedValue({ imported: 1, skipped: 0, plannedMediaItemIds: [] });

      await service.import({
        userId: 'user-1',
        source: 'kinorium',
        items: [
          {
            imdbId: 'tt0000001',
            state: 'completed',
            episodes: [
              { season: 1, episode: 2, watchedAt: '2020-05-02T20:00:00.000Z' },
              { season: 1, episode: 1, watchedAt: '2020-05-01T20:00:00.000Z' },
            ],
          },
        ],
        overwriteExisting: false,
      });

      expect(repo.bulkImport).toHaveBeenCalledWith(
        'user-1',
        [expect.objectContaining({ watchedAt: new Date('2020-05-02T20:00:00.000Z') })],
        false,
      );
    });

    it('passes notes and episodes of unmatched titles to the background batch', async () => {
      const entry = {
        state: 'watching' as const,
        title: 'Фолаут',
        originalTitle: 'Fallout',
        year: 2024,
        mediaType: 'show' as const,
        episodes: [{ season: 1, episode: 2 }],
      };

      await service.import({
        userId: 'user-1',
        source: 'kinorium',
        items: [entry],
        overwriteExisting: false,
      });

      expect(importPendingService.createPendingBatches).toHaveBeenCalledWith(
        'user-1',
        'kinorium',
        [entry],
        false,
      );
      expect(episodeProgress.markImportedEpisodes).not.toHaveBeenCalled();
    });
  });

  describe('pending batch creation', () => {
    it('calls createPendingBatches and sets pendingBatch in result when not-found items have identifiers', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([]);
      importPendingService.createPendingBatches.mockResolvedValue([
        { id: 'batch-42', totalItems: 2 },
      ] as any);

      const result = await service.import({
        userId: 'user-1',
        source: 'kinobaza',
        items: [
          { imdbId: 'tt9999999', state: 'completed', title: 'Unknown Film A' },
          { tmdbId: 99999, state: 'planned', title: 'Unknown Film B' },
        ],
        overwriteExisting: false,
      });

      expect(importPendingService.createPendingBatches).toHaveBeenCalledWith(
        'user-1',
        'kinobaza',
        expect.arrayContaining([
          expect.objectContaining({ imdbId: 'tt9999999' }),
          expect.objectContaining({ tmdbId: 99999 }),
        ]),
        false,
      );
      expect(result.pendingBatch).toEqual({
        batchId: 'batch-42',
        batchIds: ['batch-42'],
        totalItems: 2,
      });
      expect(result.notFound).toBe(0);
      expect(result.details.notFound).toEqual([]);
    });

    it('keeps items in notFound when they could not be queued', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([]);
      importPendingService.createPendingBatches.mockResolvedValue([
        { id: 'batch-1', totalItems: 1 },
      ] as any);

      const result = await service.import({
        userId: 'user-1',
        source: 'kinobaza',
        items: [
          { imdbId: 'tt9999999', state: 'completed', title: 'Queued' },
          { state: 'completed', title: 'No IDs' },
        ],
        overwriteExisting: false,
      });

      expect(result.notFound).toBe(1);
      expect(result.details.notFound.map((item) => item.title)).toEqual(['No IDs']);
    });

    it('stores not-found items with only a title so they reach the review', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([]);
      importPendingService.createPendingBatches.mockResolvedValue([
        { id: 'batch-1', totalItems: 1 },
      ] as any);
      const titleOnly = { state: 'completed' as const, title: 'No IDs At All' };

      const result = await service.import({
        userId: 'user-1',
        source: 'kinobaza',
        items: [titleOnly],
        overwriteExisting: false,
      });

      expect(importPendingService.createPendingBatches).toHaveBeenCalledWith(
        'user-1',
        'kinobaza',
        [titleOnly],
        false,
      );
      expect(result.details.notFound).toEqual([]);
    });

    it('does NOT call createPendingBatches when not-found items have neither identifiers nor a title', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([]);

      const result = await service.import({
        userId: 'user-1',
        source: 'kinobaza',
        items: [{ state: 'completed', title: '  ' }],
        overwriteExisting: false,
      });

      expect(importPendingService.createPendingBatches).not.toHaveBeenCalled();
      expect(result.pendingBatch).toBeUndefined();
    });

    it('passes titled not-found items with and without a TMDB title search to the pending batches', async () => {
      const titleOnly = {
        state: 'completed' as const,
        title: 'Король Талси',
        originalTitle: 'Tulsa King',
        year: 2022,
        mediaType: 'show' as const,
        rating: 80,
      };

      await service.import({
        userId: 'user-1',
        source: 'kinorium',
        items: [titleOnly, { state: 'completed', title: 'No year', mediaType: 'movie' }],
        overwriteExisting: false,
      });

      expect(importPendingService.createPendingBatches).toHaveBeenCalledWith(
        'user-1',
        'kinorium',
        [titleOnly, { state: 'completed', title: 'No year', mediaType: 'movie' }],
        false,
      );
    });

    it('import succeeds and pendingBatch is undefined when createPendingBatches throws', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([
        { id: 'media-1', imdbId: 'tt0000001', type: 'movie' },
      ]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([]);
      repo.bulkImport.mockResolvedValue({ imported: 1, skipped: 0, plannedMediaItemIds: [] });
      // Second item is not found and has an identifier — triggers createPendingBatches
      importPendingService.createPendingBatches.mockRejectedValue(new Error('DB is down'));

      const result = await service.import({
        userId: 'user-1',
        source: 'kinobaza',
        items: [
          { imdbId: 'tt0000001', state: 'completed', title: 'Found Film' },
          { imdbId: 'tt9999999', state: 'planned', title: 'Not Found Film' },
        ],
        overwriteExisting: false,
      });

      // Core import should still succeed
      expect(result.imported).toBe(1);
      expect(result.notFound).toBe(1);
      // pendingBatch should be absent — error was swallowed
      expect(result.pendingBatch).toBeUndefined();
    });

    it('multi-batch aggregation — pendingBatch.totalItems is sum of all batch totalItems', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([]);
      importPendingService.createPendingBatches.mockResolvedValue([
        { id: 'batch-A', totalItems: 50 },
        { id: 'batch-B', totalItems: 30 },
      ] as any);

      const result = await service.import({
        userId: 'user-1',
        source: 'kinobaza',
        items: [
          { imdbId: 'tt1111111', state: 'completed', title: 'Film 1' },
          { imdbId: 'tt2222222', state: 'planned', title: 'Film 2' },
        ],
        overwriteExisting: false,
      });

      // totalItems must be the sum of both batches: 50 + 30 = 80
      expect(result.pendingBatch?.totalItems).toBe(80);
    });

    it('multi-batch aggregation — pendingBatch.batchId uses the first batch id', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([]);
      importPendingService.createPendingBatches.mockResolvedValue([
        { id: 'first-batch', totalItems: 10 },
        { id: 'second-batch', totalItems: 5 },
      ] as any);

      const result = await service.import({
        userId: 'user-1',
        source: 'kinobaza',
        items: [{ imdbId: 'tt3333333', state: 'completed', title: 'Film 3' }],
        overwriteExisting: false,
      });

      // batchId must reference the first batch, not the second
      expect(result.pendingBatch?.batchId).toBe('first-batch');
    });
  });

  describe('planned items saved to for_later', () => {
    it('calls saveItem for each matched planned item', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([
        { id: 'media-1', imdbId: 'tt0000001', type: 'movie' },
        { id: 'media-2', imdbId: 'tt0000002', type: 'movie' },
      ]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([]);
      repo.bulkImport.mockResolvedValue({
        imported: 2,
        skipped: 0,
        plannedMediaItemIds: ['media-2'],
      });

      await service.import({
        userId: 'user-1',
        source: 'kinobaza',
        items: [
          { imdbId: 'tt0000001', state: 'completed', rating: 80, title: 'Watched Film' },
          { imdbId: 'tt0000002', state: 'planned', rating: null, title: 'Want to Watch' },
        ],
        overwriteExisting: false,
      });

      // Only the planned item should be saved to for_later
      expect(savedItemsService.saveItem).toHaveBeenCalledTimes(1);
      expect(savedItemsService.saveItem).toHaveBeenCalledWith({
        userId: 'user-1',
        mediaItemId: 'media-2',
        list: 'for_later',
        context: 'import',
      });
    });

    it('does not call saveItem when no matched items are planned', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([
        { id: 'media-1', imdbId: 'tt0000001', type: 'movie' },
      ]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([]);
      repo.bulkImport.mockResolvedValue({ imported: 1, skipped: 0, plannedMediaItemIds: [] });

      await service.import({
        userId: 'user-1',
        source: 'kinobaza',
        items: [{ imdbId: 'tt0000001', state: 'completed', rating: 90, title: 'Already Watched' }],
        overwriteExisting: false,
      });

      expect(savedItemsService.saveItem).not.toHaveBeenCalled();
    });

    it('import succeeds even when saveItem throws', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([
        { id: 'media-1', imdbId: 'tt0000001', type: 'movie' },
      ]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([]);
      repo.bulkImport.mockResolvedValue({
        imported: 1,
        skipped: 0,
        plannedMediaItemIds: ['media-1'],
      });
      savedItemsService.saveItem.mockRejectedValue(new Error('saved_items DB error'));

      const result = await service.import({
        userId: 'user-1',
        source: 'kinobaza',
        items: [{ imdbId: 'tt0000001', state: 'planned', title: 'Watchlist Film' }],
        overwriteExisting: false,
      });

      // Core import should still succeed
      expect(result.imported).toBe(1);
      expect(result.skipped).toBe(0);
    });

    it('should process all 51 planned items across two saveItem chunks (50 + 1)', async () => {
      const items = Array.from({ length: 51 }, (_, i) => ({
        imdbId: `tt${String(i).padStart(7, '0')}`,
        state: 'planned' as const,
        title: `Movie ${i}`,
        rating: null,
      }));

      mediaLookup.findManyByImdbIds.mockResolvedValue(
        items.map((item, i) => ({ id: `media-${i}`, imdbId: item.imdbId, type: 'movie' })),
      );
      mediaLookup.findManyByTmdbIds.mockResolvedValue([]);
      repo.bulkImport.mockResolvedValue({
        imported: 51,
        skipped: 0,
        plannedMediaItemIds: items.map((_, i) => `media-${i}`),
      });

      await service.import({
        userId: 'user-1',
        source: 'imdb',
        items,
        overwriteExisting: false,
      });

      // All 51 planned items must have had saveItem called
      expect(savedItemsService.saveItem).toHaveBeenCalledTimes(51);
    });

    it('continues calling saveItem for subsequent planned items when one saveItem rejects', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([
        { id: 'media-1', imdbId: 'tt0000001', type: 'movie' },
        { id: 'media-2', imdbId: 'tt0000002', type: 'movie' },
        { id: 'media-3', imdbId: 'tt0000003', type: 'movie' },
      ]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([]);
      repo.bulkImport.mockResolvedValue({
        imported: 3,
        skipped: 0,
        plannedMediaItemIds: ['media-1', 'media-2', 'media-3'],
      });
      // 2nd saveItem call rejects; 1st and 3rd succeed
      savedItemsService.saveItem
        .mockResolvedValueOnce({} as any)
        .mockRejectedValueOnce(new Error('saved_items DB error'))
        .mockResolvedValueOnce({} as any);

      const result = await service.import({
        userId: 'user-1',
        source: 'kinobaza',
        items: [
          { imdbId: 'tt0000001', state: 'planned', title: 'Planned 1' },
          { imdbId: 'tt0000002', state: 'planned', title: 'Planned 2 — will fail' },
          { imdbId: 'tt0000003', state: 'planned', title: 'Planned 3' },
        ],
        overwriteExisting: false,
      });

      // All 3 saveItem calls were attempted despite the 2nd failing
      expect(savedItemsService.saveItem).toHaveBeenCalledTimes(3);
      // Core import is unaffected
      expect(result.imported).toBe(3);
      expect(result.skipped).toBe(0);
    });

    it('does not save items skipped because a state already exists (not in plannedMediaItemIds)', async () => {
      mediaLookup.findManyByImdbIds.mockResolvedValue([
        { id: 'media-1', imdbId: 'tt0000001', type: 'movie' },
        { id: 'media-2', imdbId: 'tt0000002', type: 'movie' },
      ]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([]);
      // media-1 already had a (completed) state -> skipped by ON CONFLICT DO NOTHING
      repo.bulkImport.mockResolvedValue({
        imported: 1,
        skipped: 1,
        plannedMediaItemIds: ['media-2'],
      });

      await service.import({
        userId: 'user-1',
        source: 'kinobaza',
        items: [
          { imdbId: 'tt0000001', state: 'planned', title: 'Already completed elsewhere' },
          { imdbId: 'tt0000002', state: 'planned', title: 'Really new' },
        ],
        overwriteExisting: false,
      });

      expect(savedItemsService.saveItem).toHaveBeenCalledTimes(1);
      expect(savedItemsService.saveItem).toHaveBeenCalledWith(
        expect.objectContaining({ mediaItemId: 'media-2' }),
      );
    });
  });

  describe('deduplication by resolved mediaItemId', () => {
    it('collapses entries resolving to the same mediaItemId before bulkImport (last wins)', async () => {
      // IMDB-only row and TMDB-only row both resolve to media-1
      mediaLookup.findManyByImdbIds.mockResolvedValue([
        { id: 'media-1', imdbId: 'tt0000001', type: 'movie' },
      ]);
      mediaLookup.findManyByTmdbIds.mockResolvedValue([
        { id: 'media-1', tmdbId: 550, type: 'movie' },
      ]);
      repo.bulkImport.mockResolvedValue({ imported: 1, skipped: 0, plannedMediaItemIds: [] });

      await service.import({
        userId: 'user-1',
        source: 'kinobaza',
        items: [
          { imdbId: 'tt0000001', state: 'planned', rating: null, title: 'By IMDB' },
          { tmdbId: 550, state: 'completed', rating: 70, title: 'By TMDB (last)' },
        ],
        overwriteExisting: true,
      });

      expect(repo.bulkImport).toHaveBeenCalledTimes(1);
      const passed = repo.bulkImport.mock.calls[0][1];
      expect(passed).toHaveLength(1);
      expect(passed[0]).toEqual({
        mediaItemId: 'media-1',
        state: 'completed',
        rating: 70,
        notes: null,
        watchedAt: null,
      });
    });
  });
});
