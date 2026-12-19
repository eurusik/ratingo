import { getQueueToken } from '@nestjs/bullmq';
import { Test } from '@nestjs/testing';

import { ExternalApiException } from '@/common/exceptions/external-api.exception';
import { type EpisodeMissingOriginalTitle } from '@/modules/ingestion/domain/models/episode-details.model';
import { EPISODE_SCHEDULE_PORT } from '@/modules/ingestion/domain/ports/episode-schedule.port';
import { EPISODE_ORIGINAL_TITLES_REPOSITORY } from '@/modules/ingestion/domain/repositories/episode-original-titles.repository.interface';
import {
  BACKFILL_EPISODE_ORIGINAL_TITLES_JOB_PRIORITY,
  INGESTION_QUEUE,
  IngestionJob,
} from '@/modules/ingestion/ingestion.constants';
import { CLOCK_PORT } from '@/modules/shared/clock';
import { type BackfillEpisodeOriginalTitlesJobData } from '@/modules/shared/contracts';

import { TmdbEpisodeSourcesService } from '../services/tmdb-episode-sources.service';

import { BackfillEpisodeOriginalTitlesPipeline } from './backfill-episode-original-titles.pipeline';

const NOW = new Date('2026-12-14T08:00:00.000Z');

describe('BackfillEpisodeOriginalTitlesPipeline', () => {
  let pipeline: BackfillEpisodeOriginalTitlesPipeline;
  let repository: {
    findCandidates: jest.Mock;
    findEpisodesMissingOriginalTitle: jest.Mock;
    fillOriginalTitles: jest.Mock;
    copyUntranslatedTvMazeTitles: jest.Mock;
    markChecked: jest.Mock;
  };
  let fetchEnglish: jest.Mock;
  let getEpisodesByImdbId: jest.Mock;
  let getEpisodesByShowName: jest.Mock;
  let addBulk: jest.Mock;

  const job: BackfillEpisodeOriginalTitlesJobData = {
    showId: 'show-a',
    tmdbId: 1418,
    imdbId: 'tt0898266',
    titles: ['The Big Bang Theory', 'Теорія великого вибуху'],
    firstAirYear: 2007,
  };
  const tvMazeEpisode: EpisodeMissingOriginalTitle = {
    id: 's3e8',
    seasonNumber: 3,
    number: 8,
    tmdbId: null,
  };
  const tmdbEpisode: EpisodeMissingOriginalTitle = {
    id: 's4e1',
    seasonNumber: 4,
    number: 1,
    tmdbId: 9001,
  };
  const duckEpisode = {
    seasonNumber: 3,
    number: 8,
    title: 'The Adhesive Duck Deficiency',
    airDate: new Date('2009-11-16T00:00:00.000Z'),
  };

  beforeEach(async () => {
    repository = {
      findCandidates: jest.fn().mockResolvedValue([]),
      findEpisodesMissingOriginalTitle: jest.fn().mockResolvedValue([]),
      fillOriginalTitles: jest.fn().mockImplementation(async (fills: unknown[]) => fills.length),
      copyUntranslatedTvMazeTitles: jest.fn().mockResolvedValue(0),
      markChecked: jest.fn().mockResolvedValue(undefined),
    };
    fetchEnglish = jest.fn().mockResolvedValue({ episodes: new Map(), failedSeasons: [] });
    getEpisodesByImdbId = jest.fn().mockResolvedValue([]);
    getEpisodesByShowName = jest.fn().mockResolvedValue([]);
    addBulk = jest.fn().mockResolvedValue([]);

    const module = await Test.createTestingModule({
      providers: [
        BackfillEpisodeOriginalTitlesPipeline,
        { provide: EPISODE_ORIGINAL_TITLES_REPOSITORY, useValue: repository },
        { provide: getQueueToken(INGESTION_QUEUE), useValue: { addBulk } },
        { provide: TmdbEpisodeSourcesService, useValue: { fetchEnglish } },
        {
          provide: EPISODE_SCHEDULE_PORT,
          useValue: { getEpisodesByImdbId, getEpisodesByShowName },
        },
        { provide: CLOCK_PORT, useValue: { now: () => NOW } },
      ],
    }).compile();
    pipeline = module.get(BackfillEpisodeOriginalTitlesPipeline);
  });

  it('copies untranslated TVMaze names first, then queues shows behind the regular jobs', async () => {
    repository.findCandidates
      .mockResolvedValueOnce([
        {
          showId: 'show-a',
          tmdbId: 1418,
          imdbId: 'tt0898266',
          titles: ['The Big Bang Theory'],
          firstAirYear: 2007,
        },
      ])
      .mockResolvedValueOnce([]);

    await pipeline.dispatch();

    expect(repository.copyUntranslatedTvMazeTitles).toHaveBeenCalledTimes(1);
    expect(repository.copyUntranslatedTvMazeTitles.mock.invocationCallOrder[0]).toBeLessThan(
      repository.findCandidates.mock.invocationCallOrder[0],
    );
    expect(addBulk).toHaveBeenCalledWith([
      expect.objectContaining({
        name: IngestionJob.BACKFILL_EPISODE_ORIGINAL_TITLES_ITEM,
        data: {
          showId: 'show-a',
          tmdbId: 1418,
          imdbId: 'tt0898266',
          titles: ['The Big Bang Theory'],
          firstAirYear: 2007,
        },
        opts: expect.objectContaining({ priority: BACKFILL_EPISODE_ORIGINAL_TITLES_JOB_PRIORITY }),
      }),
    ]);
  });

  it('fills TVMaze episodes from TVMaze and TMDB episodes from English TMDB, then marks the show', async () => {
    repository.findEpisodesMissingOriginalTitle.mockResolvedValue([tvMazeEpisode, tmdbEpisode]);
    getEpisodesByImdbId.mockResolvedValue([duckEpisode]);
    fetchEnglish.mockResolvedValue({
      episodes: new Map([[4, [{ tmdbId: 9001, number: 1, title: 'The Robotic Manipulation' }]]]),
      failedSeasons: [],
    });

    await pipeline.processItem(job);

    expect(fetchEnglish).toHaveBeenCalledWith(1418, [4]);
    expect(repository.fillOriginalTitles).toHaveBeenCalledWith([
      { id: 's3e8', originalTitle: 'The Adhesive Duck Deficiency' },
      { id: 's4e1', originalTitle: 'The Robotic Manipulation' },
    ]);
    expect(repository.markChecked).toHaveBeenCalledWith('show-a', NOW);
  });

  it('falls back to a TVMaze name search that matches the first air year', async () => {
    repository.findEpisodesMissingOriginalTitle.mockResolvedValue([tvMazeEpisode]);
    getEpisodesByShowName
      .mockResolvedValueOnce([
        { ...duckEpisode, title: 'Wrong show', airDate: new Date('2019-01-01') },
      ])
      .mockResolvedValueOnce([duckEpisode]);

    await pipeline.processItem({ ...job, imdbId: null, firstAirYear: 2009 });

    expect(getEpisodesByImdbId).not.toHaveBeenCalled();
    expect(getEpisodesByShowName).toHaveBeenNthCalledWith(1, 'The Big Bang Theory');
    expect(getEpisodesByShowName).toHaveBeenNthCalledWith(2, 'Теорія великого вибуху');
    expect(repository.fillOriginalTitles).toHaveBeenCalledWith([
      { id: 's3e8', originalTitle: 'The Adhesive Duck Deficiency' },
    ]);
  });

  it('marks a show it cannot fill so the next run does not queue it again', async () => {
    repository.findEpisodesMissingOriginalTitle.mockResolvedValue([tvMazeEpisode]);

    await pipeline.processItem({ ...job, imdbId: null });

    expect(repository.fillOriginalTitles).toHaveBeenCalledWith([]);
    expect(repository.markChecked).toHaveBeenCalledWith('show-a', NOW);
  });

  it('calls no provider when nothing is missing', async () => {
    await pipeline.processItem(job);

    expect(getEpisodesByImdbId).not.toHaveBeenCalled();
    expect(fetchEnglish).not.toHaveBeenCalled();
    expect(repository.markChecked).toHaveBeenCalledWith('show-a', NOW);
  });

  it('keeps what it filled, leaves the show unmarked and fails when a TMDB season failed', async () => {
    repository.findEpisodesMissingOriginalTitle.mockResolvedValue([tvMazeEpisode, tmdbEpisode]);
    getEpisodesByImdbId.mockResolvedValue([duckEpisode]);
    fetchEnglish.mockResolvedValue({ episodes: new Map(), failedSeasons: [4] });

    await expect(pipeline.processItem(job)).rejects.toBeInstanceOf(ExternalApiException);
    expect(repository.fillOriginalTitles).toHaveBeenCalledWith([
      { id: 's3e8', originalTitle: 'The Adhesive Duck Deficiency' },
    ]);
    expect(repository.markChecked).not.toHaveBeenCalled();
  });
});
