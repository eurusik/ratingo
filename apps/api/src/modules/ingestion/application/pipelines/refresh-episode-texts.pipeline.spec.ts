import { getQueueToken } from '@nestjs/bullmq';
import { Test, type TestingModule } from '@nestjs/testing';

import { PairMethod } from '@/modules/ingestion/domain/constants/episode-alignment.constants';
import { type StoredEpisode } from '@/modules/ingestion/domain/models/episode-details.model';
import { EPISODE_DETAILS_BACKFILL_REPOSITORY } from '@/modules/ingestion/domain/repositories/episode-details-backfill.repository.interface';
import {
  BACKFILL_QUEUE,
  INGESTION_QUEUE,
  IngestionJob,
} from '@/modules/ingestion/ingestion.constants';
import { CLOCK_PORT } from '@/modules/shared/clock';
import { TmdbAdapter } from '@/modules/tmdb/public';

import { EpisodeAlignmentService } from '../services/episode-alignment.service';

import { RefreshEpisodeTextsPipeline } from './refresh-episode-texts.pipeline';

describe('RefreshEpisodeTextsPipeline', () => {
  const now = new Date('2026-12-13T10:50:00.000Z');
  let pipeline: RefreshEpisodeTextsPipeline;
  let repository: {
    findTextsRefreshCandidates: jest.Mock;
    findEpisodes: jest.Mock;
    updateEpisodeDetails: jest.Mock;
    markEpisodeTextsSynced: jest.Mock;
  };
  let changesFetcher: { getChangedShowIds: jest.Mock; getShowSeasonChanges: jest.Mock };
  let tmdbAdapter: { changesFetcher: typeof changesFetcher };
  let resolve: jest.Mock;
  let save: jest.Mock;
  let backfillQueue: { addBulk: jest.Mock; getJobCounts: jest.Mock };
  let ingestionQueue: { getJobs: jest.Mock };

  beforeEach(async () => {
    repository = {
      findTextsRefreshCandidates: jest.fn().mockResolvedValue([]),
      findEpisodes: jest.fn().mockResolvedValue([]),
      updateEpisodeDetails: jest.fn().mockResolvedValue(0),
      markEpisodeTextsSynced: jest.fn().mockResolvedValue(undefined),
    };
    changesFetcher = {
      getChangedShowIds: jest.fn().mockResolvedValue({ tmdbIds: [], totalPages: 1 }),
      getShowSeasonChanges: jest.fn().mockResolvedValue([]),
    };
    tmdbAdapter = { changesFetcher };
    resolve = jest
      .fn()
      .mockResolvedValue({ records: [], localized: new Map(), failedSeasons: [], pending: null });
    save = jest.fn().mockResolvedValue(undefined);
    backfillQueue = {
      addBulk: jest.fn().mockResolvedValue([]),
      getJobCounts: jest.fn().mockResolvedValue({ waiting: 0, active: 0, delayed: 0 }),
    };
    ingestionQueue = { getJobs: jest.fn().mockResolvedValue([]) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RefreshEpisodeTextsPipeline,
        { provide: EPISODE_DETAILS_BACKFILL_REPOSITORY, useValue: repository },
        { provide: getQueueToken(BACKFILL_QUEUE), useValue: backfillQueue },
        { provide: getQueueToken(INGESTION_QUEUE), useValue: ingestionQueue },
        { provide: TmdbAdapter, useValue: tmdbAdapter },
        { provide: EpisodeAlignmentService, useValue: { resolve, save } },
        { provide: CLOCK_PORT, useValue: { now: () => now } },
      ],
    }).compile();

    pipeline = module.get(RefreshEpisodeTextsPipeline);
  });

  describe('dispatch', () => {
    it('reads every change page from the day six hours back and queues stored shows that are due', async () => {
      changesFetcher.getChangedShowIds
        .mockResolvedValueOnce({ tmdbIds: [45790, 1], totalPages: 2 })
        .mockResolvedValueOnce({ tmdbIds: [195229], totalPages: 2 });
      repository.findTextsRefreshCandidates
        .mockResolvedValueOnce([
          { showId: 'jojo', tmdbId: 45790, episodeTextsSyncedAt: null },
          {
            showId: 'fresh',
            tmdbId: 1,
            episodeTextsSyncedAt: new Date('2026-12-13T09:30:00.000Z'),
          },
        ])
        .mockResolvedValueOnce([
          {
            showId: 'house',
            tmdbId: 195229,
            episodeTextsSyncedAt: new Date('2026-12-13T07:51:00.000Z'),
          },
        ]);

      await pipeline.dispatch();

      expect(changesFetcher.getChangedShowIds).toHaveBeenNthCalledWith(1, '2026-12-13', 1);
      expect(changesFetcher.getChangedShowIds).toHaveBeenNthCalledWith(2, '2026-12-13', 2);
      expect(backfillQueue.addBulk).toHaveBeenNthCalledWith(1, [
        {
          name: IngestionJob.REFRESH_EPISODE_TEXTS_ITEM,
          data: { showId: 'jojo', tmdbId: 45790, changedSince: '2026-12-13T04:50:00.000Z' },
          opts: { jobId: 'refresh-episode-texts_jojo_2026121310' },
        },
      ]);
      expect(backfillQueue.addBulk).toHaveBeenNthCalledWith(2, [
        {
          name: IngestionJob.REFRESH_EPISODE_TEXTS_ITEM,
          data: { showId: 'house', tmdbId: 195229, changedSince: '2026-12-13T07:51:00.000Z' },
          opts: { jobId: 'refresh-episode-texts_house_2026121310' },
        },
      ]);
    });

    it('skips the run while the backfill queue is draining other work', async () => {
      backfillQueue.getJobCounts.mockResolvedValue({ waiting: 480, active: 15, delayed: 5 });

      await pipeline.dispatch();

      expect(changesFetcher.getChangedShowIds).not.toHaveBeenCalled();
    });

    it('skips the run while a tracked shows batch is still syncing', async () => {
      ingestionQueue.getJobs.mockResolvedValue([
        { name: IngestionJob.SYNC_SHOW },
        { name: IngestionJob.SYNC_TRACKED_SHOW_BATCH },
      ]);

      await pipeline.dispatch();

      expect(changesFetcher.getChangedShowIds).not.toHaveBeenCalled();
    });
  });

  describe('processItem', () => {
    const episode = (seasonNumber: number, number: number, title: string): StoredEpisode => ({
      id: `s${seasonNumber}e${number}`,
      seasonNumber,
      number,
      tmdbId: null,
      title,
      overview: null,
      airDate: new Date('2014-06-06T00:00:00Z'),
      runtime: 24,
      stillPath: '/still.jpg',
      rating: 8,
    });
    const job = { showId: 'jojo', tmdbId: 45790, changedSince: '2026-12-13T07:50:00.000Z' };

    it('resolves the alignment once changed seasons are found and writes the new Ukrainian title', async () => {
      changesFetcher.getShowSeasonChanges.mockResolvedValue([
        { seasonNumber: 6, changedAt: new Date('2026-12-13T06:00:00.000Z') },
        { seasonNumber: 2, changedAt: new Date('2026-12-13T09:12:00.000Z') },
        { seasonNumber: 0, changedAt: new Date('2026-12-13T09:13:00.000Z') },
      ]);
      repository.findEpisodes.mockResolvedValue([
        episode(2, 10, 'The Emperor and the Hanged Man, Part 1'),
        episode(6, 1, 'Залізна куля'),
      ]);
      resolve.mockResolvedValue({
        records: [
          {
            seasonNumber: 2,
            number: 10,
            tmdbEpisodeId: 210,
            tmdbSeason: 2,
            tmdbNumber: 10,
            part: 0,
            method: PairMethod.DATE,
            confidence: 1,
          },
        ],
        localized: new Map([
          [
            2,
            [{ tmdbId: 210, number: 10, title: 'Emperor і Hanged Man (частина 1)', overview: '' }],
          ],
        ]),
        failedSeasons: [],
        pending: null,
      });

      await pipeline.processItem(job);

      expect(changesFetcher.getShowSeasonChanges).toHaveBeenCalledWith(
        45790,
        '2026-12-13',
        '2026-12-13',
      );
      expect(resolve).toHaveBeenCalledWith(
        expect.objectContaining({ showId: 'jojo', tmdbId: 45790, seasons: [2, 6] }),
      );
      expect(repository.updateEpisodeDetails).toHaveBeenCalledWith([
        expect.objectContaining({
          id: 's2e10',
          next: expect.objectContaining({ title: 'Emperor і Hanged Man (частина 1)' }),
        }),
      ]);
      expect(repository.markEpisodeTextsSynced).toHaveBeenCalledWith('jojo', now);
    });

    it('only stamps the show when no season changed since the last refresh', async () => {
      changesFetcher.getShowSeasonChanges.mockResolvedValue([
        { seasonNumber: 2, changedAt: new Date('2026-12-13T07:00:00.000Z') },
      ]);

      await pipeline.processItem(job);

      expect(resolve).not.toHaveBeenCalled();
      expect(repository.markEpisodeTextsSynced).toHaveBeenCalledWith('jojo', now);
    });

    it('fails without stamping when TMDB seasons failed, so the next attempt retries them', async () => {
      changesFetcher.getShowSeasonChanges.mockResolvedValue([
        { seasonNumber: 2, changedAt: new Date('2026-12-13T09:12:00.000Z') },
      ]);
      repository.findEpisodes.mockResolvedValue([episode(2, 10, 'The Emperor')]);
      resolve.mockResolvedValue({
        records: [],
        localized: new Map(),
        failedSeasons: [2],
        pending: null,
      });

      await expect(pipeline.processItem(job)).rejects.toThrow('TMDB seasons request failed');
      expect(repository.markEpisodeTextsSynced).not.toHaveBeenCalled();
    });

    it('saves the pending alignment after writing episodes', async () => {
      const pending = { alignment: { aired: 1, paired: 1 }, records: [] };
      changesFetcher.getShowSeasonChanges.mockResolvedValue([
        { seasonNumber: 2, changedAt: new Date('2026-12-13T09:12:00.000Z') },
      ]);
      repository.findEpisodes.mockResolvedValue([episode(2, 10, 'The Emperor')]);
      resolve.mockResolvedValue({
        records: [],
        localized: new Map(),
        failedSeasons: [],
        pending,
      });

      await pipeline.processItem(job);

      expect(save).toHaveBeenCalledWith('jojo', pending);
    });
  });
});
