import { getQueueToken } from '@nestjs/bullmq';
import { Test, type TestingModule } from '@nestjs/testing';

import { ExternalApiException } from '@/common/exceptions/external-api.exception';
import { formatUtcDayId } from '@/common/utils/date.util';
import { SourceValuesService } from '@/modules/fixes/public';
import {
  EPISODE_ALIGNMENT_VERSION,
  PairMethod,
} from '@/modules/ingestion/domain/constants/episode-alignment.constants';
import { buildEpisodeAlignmentJobId } from '@/modules/ingestion/domain/job-ids';
import { type EpisodePairRecord } from '@/modules/ingestion/domain/models/episode-alignment.model';
import { type StoredEpisode } from '@/modules/ingestion/domain/models/episode-details.model';
import { type StoredTvMazeShowLookup } from '@/modules/ingestion/domain/models/tvmaze-show-lookup.model';
import { EPISODE_ALIGNMENT_REPOSITORY } from '@/modules/ingestion/domain/repositories/episode-alignment.repository.interface';
import { EPISODE_DETAILS_BACKFILL_REPOSITORY } from '@/modules/ingestion/domain/repositories/episode-details-backfill.repository.interface';
import {
  ALIGN_SHOW_EPISODES_JOB_PRIORITY,
  BACKFILL_EPISODE_DETAILS_BATCH_SIZE,
  INGESTION_QUEUE,
  IngestionJob,
} from '@/modules/ingestion/ingestion.constants';
import { CLOCK_PORT } from '@/modules/shared/clock';

import { EpisodeAlignmentService } from '../services/episode-alignment.service';
import { TvMazeEnrichmentService } from '../services/tvmaze-enrichment.service';

import { AlignShowEpisodesPipeline } from './align-show-episodes.pipeline';

const lookup: StoredTvMazeShowLookup = {
  mediaItemId: 'media-1',
  imdbId: 'tt0206512',
  title: 'Губка Боб',
  originalTitle: 'SpongeBob SquarePants',
  releaseDate: new Date('1999-05-01T00:00:00.000Z'),
};

describe('AlignShowEpisodesPipeline', () => {
  const now = new Date('2026-12-15T01:00:00.000Z');
  let pipeline: AlignShowEpisodesPipeline;
  let episodes: { findEpisodes: jest.Mock; updateEpisodeDetails: jest.Mock };
  let alignments: { findOutdated: jest.Mock; findTvMazeLookup: jest.Mock };
  let tvMaze: { findEpisodes: jest.Mock };
  let findOriginalTitles: jest.Mock;
  let align: jest.Mock;
  let save: jest.Mock;
  let markUnaligned: jest.Mock;
  let addBulk: jest.Mock;

  beforeEach(async () => {
    episodes = {
      findEpisodes: jest.fn().mockResolvedValue([]),
      updateEpisodeDetails: jest.fn().mockResolvedValue(0),
    };
    alignments = {
      findOutdated: jest.fn().mockResolvedValue([]),
      findTvMazeLookup: jest.fn().mockResolvedValue(lookup),
    };
    tvMaze = { findEpisodes: jest.fn().mockResolvedValue([]) };
    findOriginalTitles = jest.fn().mockResolvedValue(new Map());
    align = jest
      .fn()
      .mockResolvedValue({ records: [], localized: new Map(), failedSeasons: [], pending: null });
    save = jest.fn().mockResolvedValue(undefined);
    markUnaligned = jest.fn().mockResolvedValue(undefined);
    addBulk = jest.fn().mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AlignShowEpisodesPipeline,
        { provide: EPISODE_DETAILS_BACKFILL_REPOSITORY, useValue: episodes },
        { provide: EPISODE_ALIGNMENT_REPOSITORY, useValue: alignments },
        { provide: getQueueToken(INGESTION_QUEUE), useValue: { addBulk } },
        { provide: EpisodeAlignmentService, useValue: { align, save, markUnaligned } },
        { provide: TvMazeEnrichmentService, useValue: tvMaze },
        { provide: SourceValuesService, useValue: { findOriginalTitles } },
        { provide: CLOCK_PORT, useValue: { now: () => now } },
      ],
    }).compile();
    pipeline = module.get(AlignShowEpisodesPipeline);
  });

  describe('dispatch', () => {
    it('pages outdated shows by cursor and queues one item per show', async () => {
      alignments.findOutdated
        .mockResolvedValueOnce([
          { showId: 'show-a', tmdbId: 1 },
          { showId: 'show-b', tmdbId: 2 },
        ])
        .mockResolvedValueOnce([]);

      await pipeline.dispatch();

      const day = formatUtcDayId(now);
      expect(addBulk).toHaveBeenCalledTimes(1);
      expect(addBulk).toHaveBeenCalledWith([
        {
          name: IngestionJob.ALIGN_SHOW_EPISODES_ITEM,
          data: { showId: 'show-a', tmdbId: 1 },
          opts: {
            jobId: buildEpisodeAlignmentJobId('show-a', day),
            priority: ALIGN_SHOW_EPISODES_JOB_PRIORITY,
          },
        },
        {
          name: IngestionJob.ALIGN_SHOW_EPISODES_ITEM,
          data: { showId: 'show-b', tmdbId: 2 },
          opts: {
            jobId: buildEpisodeAlignmentJobId('show-b', day),
            priority: ALIGN_SHOW_EPISODES_JOB_PRIORITY,
          },
        },
      ]);
      expect(alignments.findOutdated).toHaveBeenNthCalledWith(
        1,
        { cursor: undefined, limit: BACKFILL_EPISODE_DETAILS_BATCH_SIZE },
        EPISODE_ALIGNMENT_VERSION,
      );
      expect(alignments.findOutdated).toHaveBeenNthCalledWith(
        2,
        { cursor: 'show-b', limit: BACKFILL_EPISODE_DETAILS_BATCH_SIZE },
        EPISODE_ALIGNMENT_VERSION,
      );
    });

    it('queues nothing when every alignment is current', async () => {
      await pipeline.dispatch();

      expect(addBulk).not.toHaveBeenCalled();
    });
  });

  describe('processItem', () => {
    const job = { showId: 'show-1', tmdbId: 387 };
    const tvMazeEpisode = {
      seasonNumber: 1,
      number: 1,
      title: 'Pilot',
      overview: 'English overview',
    };
    const storedEpisode: StoredEpisode = {
      id: 's1e1',
      tmdbId: null,
      seasonNumber: 1,
      number: 1,
      title: 'Old title',
      overview: null,
      airDate: new Date('2014-06-06T00:00:00Z'),
      runtime: 24,
      stillPath: null,
      rating: null,
    };
    const record: EpisodePairRecord = {
      seasonNumber: 1,
      number: 1,
      tmdbEpisodeId: 101,
      tmdbSeason: 1,
      tmdbNumber: 1,
      part: 0,
      method: PairMethod.DATE,
      confidence: 1,
    };

    it('looks a show up on TVMaze by its IMDb id and titles', async () => {
      await pipeline.processItem(job);

      expect(tvMaze.findEpisodes).toHaveBeenCalledWith(lookup);
    });

    it('also looks it up by the original title that a moderator replaced', async () => {
      findOriginalTitles.mockResolvedValue(new Map([['media-1', 'Губка Боб Квадратні Штани']]));

      await pipeline.processItem(job);

      expect(findOriginalTitles).toHaveBeenCalledWith(['media-1']);
      expect(tvMaze.findEpisodes).toHaveBeenCalledWith({
        ...lookup,
        sourceOriginalTitle: 'Губка Боб Квадратні Штани',
      });
    });

    it('skips a show that is gone', async () => {
      alignments.findTvMazeLookup.mockResolvedValue(null);

      await pipeline.processItem(job);

      expect(tvMaze.findEpisodes).not.toHaveBeenCalled();
      expect(align).not.toHaveBeenCalled();
      expect(episodes.updateEpisodeDetails).not.toHaveBeenCalled();
      expect(markUnaligned).toHaveBeenCalledWith('show-1');
    });

    it('skips a show without TVMaze episodes', async () => {
      await pipeline.processItem(job);

      expect(align).not.toHaveBeenCalled();
      expect(episodes.updateEpisodeDetails).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
      expect(markUnaligned).toHaveBeenCalledWith('show-1');
    });

    it('fails before writing when a TMDB season failed', async () => {
      tvMaze.findEpisodes.mockResolvedValue([tvMazeEpisode]);
      episodes.findEpisodes.mockResolvedValue([storedEpisode]);
      align.mockResolvedValue({
        records: [],
        localized: new Map(),
        failedSeasons: [2],
        pending: null,
      });

      await expect(pipeline.processItem(job)).rejects.toBeInstanceOf(ExternalApiException);
      expect(episodes.updateEpisodeDetails).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
    });

    it('realigns, writes the realigned details and saves the pending alignment', async () => {
      const pending = { alignment: { aired: 1, paired: 1 }, records: [record] };
      tvMaze.findEpisodes.mockResolvedValue([tvMazeEpisode]);
      episodes.findEpisodes.mockResolvedValue([storedEpisode]);
      align.mockResolvedValue({
        records: [record],
        localized: new Map([
          [1, [{ tmdbId: 101, number: 1, title: 'Пілот', overview: 'Український опис' }]],
        ]),
        failedSeasons: [],
        pending,
      });

      await pipeline.processItem(job);

      expect(align).toHaveBeenCalledWith(
        expect.objectContaining({ showId: 'show-1', tmdbId: 387, seasons: [1], realign: true }),
      );
      expect(episodes.updateEpisodeDetails).toHaveBeenCalledWith([
        expect.objectContaining({
          id: 's1e1',
          next: expect.objectContaining({ title: 'Пілот', overview: 'Український опис' }),
        }),
      ]);
      expect(save).toHaveBeenCalledWith('show-1', pending);
      expect(episodes.updateEpisodeDetails.mock.invocationCallOrder[0]).toBeLessThan(
        save.mock.invocationCallOrder[0],
      );
    });

    it('does not save when there is no pending alignment', async () => {
      tvMaze.findEpisodes.mockResolvedValue([tvMazeEpisode]);
      episodes.findEpisodes.mockResolvedValue([storedEpisode]);

      await pipeline.processItem(job);

      expect(save).not.toHaveBeenCalled();
      expect(markUnaligned).not.toHaveBeenCalled();
    });
  });
});
