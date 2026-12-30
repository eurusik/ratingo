import { getQueueToken } from '@nestjs/bullmq';
import { Test } from '@nestjs/testing';

import { MediaType } from '@/common/enums/media-type.enum';
import { ENGLISH_TITLES_REPOSITORY } from '@/modules/ingestion/domain/repositories/english-titles.repository.interface';
import {
  BACKFILL_ENGLISH_TITLES_JOB_PRIORITY,
  INGESTION_QUEUE,
  IngestionJob,
} from '@/modules/ingestion/ingestion.constants';
import { CLOCK_PORT } from '@/modules/shared/clock';
import { TmdbAdapter } from '@/modules/tmdb/public';

import { BackfillEnglishTitlesPipeline } from './backfill-english-titles.pipeline';

const NOW = new Date('2026-12-14T08:00:00.000Z');

describe('BackfillEnglishTitlesPipeline', () => {
  let pipeline: BackfillEnglishTitlesPipeline;
  let repository: { findCandidates: jest.Mock; saveEnglishTitle: jest.Mock };
  let getEnglishTitle: jest.Mock;
  let addBulk: jest.Mock;

  beforeEach(async () => {
    repository = {
      findCandidates: jest.fn().mockResolvedValue([]),
      saveEnglishTitle: jest.fn().mockResolvedValue(undefined),
    };
    getEnglishTitle = jest.fn().mockResolvedValue(null);
    addBulk = jest.fn().mockResolvedValue([]);

    const module = await Test.createTestingModule({
      providers: [
        BackfillEnglishTitlesPipeline,
        { provide: ENGLISH_TITLES_REPOSITORY, useValue: repository },
        { provide: getQueueToken(INGESTION_QUEUE), useValue: { addBulk } },
        { provide: TmdbAdapter, useValue: { translations: { getEnglishTitle } } },
        { provide: CLOCK_PORT, useValue: { now: () => NOW } },
      ],
    }).compile();
    pipeline = module.get(BackfillEnglishTitlesPipeline);
  });

  it('queues titles with a type-scoped job id behind the regular jobs', async () => {
    repository.findCandidates
      .mockResolvedValueOnce([{ mediaItemId: 'm1', tmdbId: 95479, type: MediaType.SHOW }])
      .mockResolvedValueOnce([]);

    await pipeline.dispatch();

    expect(addBulk).toHaveBeenCalledWith([
      {
        name: IngestionJob.BACKFILL_ENGLISH_TITLES_ITEM,
        data: { mediaItemId: 'm1', tmdbId: 95479, type: MediaType.SHOW },
        opts: {
          jobId: 'backfill-english-title_show_95479_20261214',
          priority: BACKFILL_ENGLISH_TITLES_JOB_PRIORITY,
        },
      },
    ]);
    expect(repository.findCandidates).toHaveBeenLastCalledWith(
      expect.objectContaining({ cursor: 'm1' }),
    );
  });

  it('stores the English title and marks the title checked', async () => {
    getEnglishTitle.mockResolvedValue('Jujutsu Kaisen');

    const title = { mediaItemId: 'm1', tmdbId: 95479, type: MediaType.SHOW };

    await pipeline.processItem(title);

    expect(getEnglishTitle).toHaveBeenCalledWith(95479, MediaType.SHOW);
    expect(repository.saveEnglishTitle).toHaveBeenCalledWith(title, 'Jujutsu Kaisen', NOW);
  });

  it('marks a title without an English translation so a rerun skips it', async () => {
    const title = { mediaItemId: 'm2', tmdbId: 1, type: MediaType.MOVIE };

    await pipeline.processItem(title);

    expect(repository.saveEnglishTitle).toHaveBeenCalledWith(title, null, NOW);
  });

  it('walks every page with the last id as the cursor', async () => {
    repository.findCandidates
      .mockResolvedValueOnce([{ mediaItemId: 'm1', tmdbId: 1, type: MediaType.SHOW }])
      .mockResolvedValueOnce([{ mediaItemId: 'm2', tmdbId: 2, type: MediaType.MOVIE }])
      .mockResolvedValueOnce([]);

    await pipeline.dispatch();

    expect(addBulk).toHaveBeenCalledTimes(2);
    expect(repository.findCandidates.mock.calls.map(([page]) => page.cursor)).toEqual([
      undefined,
      'm1',
      'm2',
    ]);
  });

  it('leaves a title unchecked when TMDB fails, so the job retries', async () => {
    getEnglishTitle.mockRejectedValue(new Error('TMDB down'));

    await expect(
      pipeline.processItem({ mediaItemId: 'm1', tmdbId: 95479, type: MediaType.SHOW }),
    ).rejects.toThrow('TMDB down');
    expect(repository.saveEnglishTitle).not.toHaveBeenCalled();
  });
});
