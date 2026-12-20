import { getQueueToken } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { addUtcDays, formatUtcDayId, utcDateFromDayId } from '@/common/utils/date.util';
import {
  EPISODE_ALIGNMENT_VERSION,
  PairMethod,
} from '@/modules/ingestion/domain/constants/episode-alignment.constants';
import { alignableStoredEpisodes } from '@/modules/ingestion/domain/alignable-episodes';
import {
  oursFingerprint,
  tmdbSeasonFingerprints,
} from '@/modules/ingestion/domain/episode-alignment-fingerprint';
import { type StoredEpisode } from '@/modules/ingestion/domain/models/episode-details.model';
import { buildEpisodeAlignmentJobId } from '@/modules/ingestion/domain/job-ids';
import {
  type AlignableEpisode,
  type EpisodePairRecord,
} from '@/modules/ingestion/domain/models/episode-alignment.model';
import { type NormalizedEpisode } from '@/modules/ingestion/domain/models/normalized-media.model';
import { EPISODE_ALIGNMENT_METRICS_PORT } from '@/modules/ingestion/domain/ports/episode-alignment-metrics.port';
import { EPISODE_ALIGNMENT_REPOSITORY } from '@/modules/ingestion/domain/repositories/episode-alignment.repository.interface';
import {
  ALIGN_SHOW_EPISODES_JOB_PRIORITY,
  INGESTION_QUEUE,
  IngestionJob,
} from '@/modules/ingestion/ingestion.constants';
import { CLOCK_PORT } from '@/modules/shared/clock';

import { EpisodeAlignmentService } from './episode-alignment.service';
import { TmdbEpisodeSourcesService } from './tmdb-episode-sources.service';

const day = utcDateFromDayId;
const now = day('20261213');
const firstAired = day('20260105');

const ours = (count: number): AlignableEpisode[] =>
  Array.from({ length: count }, (_, index) => ({
    season: 1,
    number: index + 1,
    titles: [`Original ${index + 1}`],
    airDate: addUtcDays(firstAired, index * 7),
    runtime: 45,
  }));

const tmdbEpisodes = (count: number): NormalizedEpisode[] =>
  Array.from({ length: count }, (_, index) => ({
    tmdbId: 1000 + index + 1,
    number: index + 1,
    title: `Оригінал ${index + 1}`,
    airDate: addUtcDays(firstAired, index * 7),
    runtime: 45,
  }));

const pair = (number: number, tmdbEpisodeId: number): EpisodePairRecord => ({
  seasonNumber: 1,
  number,
  tmdbEpisodeId,
  tmdbSeason: 1,
  tmdbNumber: number,
  part: 0,
  method: PairMethod.DATE,
  confidence: 0.9,
});

const storedEpisode = (number: number, details: Partial<StoredEpisode> = {}): StoredEpisode => ({
  id: `episode-${number}`,
  tmdbId: null,
  seasonNumber: 1,
  number,
  title: `Original ${number}`,
  overview: null,
  airDate: addUtcDays(firstAired, (number - 1) * 7),
  runtime: 45,
  stillPath: null,
  rating: null,
  ...details,
});

describe('EpisodeAlignmentService', () => {
  let service: EpisodeAlignmentService;
  let fetchLocalized: jest.Mock;
  let fetchEnglish: jest.Mock;
  let repository: { find: jest.Mock; findShowId: jest.Mock; save: jest.Mock };
  let metrics: { recordCoverage: jest.Mock };
  let queue: { add: jest.Mock };

  const localized = (episodes = tmdbEpisodes(2), failedSeasons: number[] = []) => ({
    episodes: new Map([[1, episodes]]),
    failedSeasons,
  });

  const currentStored = (episodes: AlignableEpisode[], tmdb: NormalizedEpisode[]) => ({
    alignment: {
      oursFingerprint: oursFingerprint(episodes),
      tmdbFingerprints: tmdbSeasonFingerprints(new Map([[1, tmdb]])),
      version: EPISODE_ALIGNMENT_VERSION,
      aired: episodes.length,
      paired: episodes.length,
    },
    pairs: tmdb.map(({ tmdbId, number }) => pair(number, tmdbId!)),
  });

  beforeEach(async () => {
    fetchLocalized = jest.fn().mockResolvedValue(localized());
    fetchEnglish = jest.fn().mockResolvedValue({ episodes: new Map(), failedSeasons: [] });
    repository = {
      find: jest.fn().mockResolvedValue(null),
      findShowId: jest.fn().mockResolvedValue('show-1'),
      save: jest
        .fn()
        .mockImplementation((_showId, _alignment, records: unknown[]) =>
          Promise.resolve(records.length),
        ),
    };
    metrics = { recordCoverage: jest.fn() };
    queue = { add: jest.fn().mockResolvedValue(undefined) };

    const module = await Test.createTestingModule({
      providers: [
        EpisodeAlignmentService,
        { provide: TmdbEpisodeSourcesService, useValue: { fetchLocalized, fetchEnglish } },
        { provide: EPISODE_ALIGNMENT_REPOSITORY, useValue: repository },
        { provide: EPISODE_ALIGNMENT_METRICS_PORT, useValue: metrics },
        { provide: CLOCK_PORT, useValue: { now: () => now } },
        { provide: getQueueToken(INGESTION_QUEUE), useValue: queue },
      ],
    }).compile();
    service = module.get(EpisodeAlignmentService);
  });

  describe('align', () => {
    it('reuses stored pairs without an English request when fingerprints match', async () => {
      repository.find.mockResolvedValue(currentStored(ours(2), tmdbEpisodes(2)));

      const resolved = await service.align({
        showId: 'show-1',
        tmdbId: 1399,
        seasons: [1],
        ours: ours(2),
      });

      expect(fetchEnglish).not.toHaveBeenCalled();
      expect(resolved.records).toEqual([pair(1, 1001), pair(2, 1002)]);
      expect(resolved.english.size).toBe(0);
      expect(resolved.pending).toBeNull();
      expect(queue.add).not.toHaveBeenCalled();
    });

    it('hands back the English names it fetched, so sync does not fetch them again', async () => {
      const english = new Map([[1, tmdbEpisodes(2)]]);
      fetchEnglish.mockResolvedValue({ episodes: english, failedSeasons: [] });

      const resolved = await service.align({
        showId: 'show-1',
        tmdbId: 1399,
        seasons: [1],
        ours: ours(2),
      });

      expect(resolved.english).toBe(english);
    });

    it('aligns on the first run and returns the alignment to save', async () => {
      const resolved = await service.align({
        showId: 'show-1',
        tmdbId: 1399,
        seasons: [1],
        ours: ours(2),
      });

      expect(fetchLocalized).toHaveBeenCalledWith(1399, [1]);
      expect(fetchEnglish).toHaveBeenCalledWith(1399, [1]);
      expect(resolved.records.map(({ tmdbEpisodeId }) => tmdbEpisodeId)).toEqual([1001, 1002]);
      expect(resolved.pending?.alignment).toMatchObject({
        version: EPISODE_ALIGNMENT_VERSION,
        aired: 2,
        paired: 2,
        oursFingerprint: oursFingerprint(ours(2)),
      });
      expect(resolved.pending?.records).toBe(resolved.records);
      expect(queue.add).not.toHaveBeenCalled();
    });

    it('enqueues a realign job and returns no pending alignment when stored pairs changed', async () => {
      repository.find.mockResolvedValue({
        alignment: {
          oursFingerprint: 'stale',
          tmdbFingerprints: {},
          version: EPISODE_ALIGNMENT_VERSION,
          aired: 2,
          paired: 2,
        },
        pairs: [pair(1, 1001), pair(2, 9999)],
      });

      const resolved = await service.align({
        showId: 'show-1',
        tmdbId: 1399,
        seasons: [1],
        ours: ours(2),
      });

      expect(queue.add).toHaveBeenCalledWith(
        IngestionJob.ALIGN_SHOW_EPISODES_ITEM,
        { showId: 'show-1', tmdbId: 1399 },
        {
          jobId: buildEpisodeAlignmentJobId('show-1', formatUtcDayId(now)),
          priority: ALIGN_SHOW_EPISODES_JOB_PRIORITY,
        },
      );
      expect(resolved.pending).toBeNull();
      expect(resolved.records.map(({ number }) => number)).toEqual([1]);
    });

    it('returns no pending alignment when a TMDB season failed', async () => {
      fetchLocalized.mockResolvedValue(localized(tmdbEpisodes(2), [3]));

      const resolved = await service.align({
        showId: 'show-1',
        tmdbId: 1399,
        seasons: [1],
        ours: ours(2),
      });

      expect(resolved.failedSeasons).toEqual([3]);
      expect(resolved.pending).toBeNull();
    });

    it('still pairs the seasons TMDB returned when a first import has no stored pairs', async () => {
      fetchLocalized.mockResolvedValue(localized(tmdbEpisodes(2), [2]));

      const resolved = await service.align({
        showId: null,
        tmdbId: 1399,
        seasons: [1, 2],
        ours: ours(2),
      });

      expect(resolved.records.map(({ tmdbEpisodeId }) => tmdbEpisodeId)).toEqual([1001, 1002]);
      expect(resolved.failedSeasons).toEqual([2]);
      expect(resolved.pending).toBeNull();
    });

    it('returns stored pairs without an English request when a localized season failed', async () => {
      repository.find.mockResolvedValue(currentStored(ours(2), tmdbEpisodes(2)));
      fetchLocalized.mockResolvedValue(localized(tmdbEpisodes(3), [2]));

      const resolved = await service.align({
        showId: 'show-1',
        tmdbId: 1399,
        seasons: [1, 2],
        ours: ours(2),
        realign: true,
      });

      expect(fetchEnglish).not.toHaveBeenCalled();
      expect(resolved.failedSeasons).toEqual([2]);
      expect(resolved.records).toEqual([pair(1, 1001), pair(2, 1002)]);
      expect(resolved.pending).toBeNull();
      expect(queue.add).not.toHaveBeenCalled();
    });

    it('does not fail when the realign job cannot be requested', async () => {
      queue.add.mockRejectedValue(new Error('redis down'));
      repository.find.mockResolvedValue({
        ...currentStored(ours(2), tmdbEpisodes(2)),
        alignment: {
          oursFingerprint: 'stale',
          tmdbFingerprints: {},
          version: EPISODE_ALIGNMENT_VERSION,
          aired: 2,
          paired: 2,
        },
        pairs: [pair(1, 1001), pair(2, 9999)],
      });
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();

      const resolved = await service.align({
        showId: 'show-1',
        tmdbId: 1399,
        seasons: [1],
        ours: ours(2),
      });

      expect(queue.add).toHaveBeenCalledTimes(1);
      expect(resolved.pending).toBeNull();
      expect(warn).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Episode alignment job request failed',
          error: 'redis down',
        }),
      );
      warn.mockRestore();
    });

    it('ignores stored pairs when realigning', async () => {
      repository.find.mockResolvedValue({
        ...currentStored(ours(2), tmdbEpisodes(2)),
        pairs: [pair(1, 9001), pair(2, 9002)],
      });

      const resolved = await service.align({
        showId: 'show-1',
        tmdbId: 1399,
        seasons: [1],
        ours: ours(2),
        realign: true,
      });

      expect(fetchEnglish).toHaveBeenCalledTimes(1);
      expect(resolved.records.map(({ tmdbEpisodeId }) => tmdbEpisodeId)).toEqual([1001, 1002]);
      expect(resolved.pending).not.toBeNull();
      expect(queue.add).not.toHaveBeenCalled();
    });

    it('makes no English request when we have no episodes', async () => {
      const resolved = await service.align({
        showId: 'show-1',
        tmdbId: 1399,
        seasons: [1],
        ours: [],
      });

      expect(fetchEnglish).not.toHaveBeenCalled();
      expect(resolved.records).toEqual([]);
      expect(resolved.pending).toBeNull();
      expect(resolved.localized.get(1)).toHaveLength(2);
    });

    it('does not read stored pairs for a show that is not stored yet', async () => {
      const resolved = await service.align({
        showId: null,
        tmdbId: 1399,
        seasons: [1],
        ours: ours(2),
      });

      expect(repository.find).not.toHaveBeenCalled();
      expect(resolved.pending).not.toBeNull();
      expect(queue.add).not.toHaveBeenCalled();
    });
  });

  describe('twinsForStored', () => {
    const storedList = [storedEpisode(1), storedEpisode(2)];
    const requestedJob = [
      IngestionJob.ALIGN_SHOW_EPISODES_ITEM,
      { showId: 'show-1', tmdbId: 1399 },
      {
        jobId: buildEpisodeAlignmentJobId('show-1', formatUtcDayId(now)),
        priority: ALIGN_SHOW_EPISODES_JOB_PRIORITY,
      },
    ];

    it('builds twins from current stored pairs without requesting a job', async () => {
      repository.find.mockResolvedValue(
        currentStored(alignableStoredEpisodes(storedList), tmdbEpisodes(2)),
      );

      const { twins, failedSeasons } = await service.twinsForStored('show-1', 1399, storedList);

      expect(fetchLocalized).toHaveBeenCalledWith(1399, [1]);
      expect(fetchEnglish).not.toHaveBeenCalled();
      expect(failedSeasons).toEqual([]);
      expect([...twins].map(([key, { tmdbId }]) => [key, tmdbId])).toEqual([
        ['1:1', 1001],
        ['1:2', 1002],
      ]);
      expect(queue.add).not.toHaveBeenCalled();
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('requests the align job when no alignment is stored', async () => {
      const { twins } = await service.twinsForStored('show-1', 1399, storedList);

      expect(queue.add).toHaveBeenCalledWith(...requestedJob);
      expect(twins.size).toBe(0);
      expect(fetchEnglish).not.toHaveBeenCalled();
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('requests the align job for an outdated alignment and still uses its pairs', async () => {
      repository.find.mockResolvedValue({
        ...currentStored(alignableStoredEpisodes(storedList), tmdbEpisodes(2)),
        alignment: {
          oursFingerprint: 'stale',
          tmdbFingerprints: {},
          version: EPISODE_ALIGNMENT_VERSION,
          aired: 2,
          paired: 2,
        },
      });

      const { twins } = await service.twinsForStored('show-1', 1399, storedList);

      expect(queue.add).toHaveBeenCalledWith(...requestedJob);
      expect([...twins.keys()]).toEqual(['1:1', '1:2']);
    });

    it('judges a stored alignment by TMDB alone, since our list changes only through sync', async () => {
      repository.find.mockResolvedValue({
        ...currentStored(alignableStoredEpisodes(storedList), tmdbEpisodes(2)),
        alignment: {
          ...currentStored(alignableStoredEpisodes(storedList), tmdbEpisodes(2)).alignment,
          oursFingerprint: 'fingerprint of the TVMaze list',
        },
      });

      await service.twinsForStored('show-1', 1399, storedList);

      expect(queue.add).not.toHaveBeenCalled();
    });

    it('does not request the align job for a show TVMaze could not serve', async () => {
      repository.find.mockResolvedValue({
        alignment: {
          oursFingerprint: '',
          tmdbFingerprints: {},
          version: EPISODE_ALIGNMENT_VERSION,
          aired: 0,
          paired: 0,
        },
        pairs: [],
      });

      await service.twinsForStored('show-1', 1399, storedList);

      expect(queue.add).not.toHaveBeenCalled();
    });

    it('does not request the align job when TMDB failed', async () => {
      fetchLocalized.mockResolvedValue(localized(tmdbEpisodes(2), [1]));

      const { failedSeasons } = await service.twinsForStored('show-1', 1399, storedList);

      expect(failedSeasons).toEqual([1]);
      expect(queue.add).not.toHaveBeenCalled();
    });

    it('pairs a TMDB-sourced stored episode by its TMDB id without reading the alignment', async () => {
      const tmdbSourced = [storedEpisode(2, { tmdbId: 1002 })];

      const { twins } = await service.twinsForStored('show-1', 1399, tmdbSourced);

      expect(repository.find).not.toHaveBeenCalled();
      expect(queue.add).not.toHaveBeenCalled();
      expect(twins.get('1:2')).toMatchObject({ tmdbId: 1002 });
    });
  });

  describe('markUnaligned', () => {
    it('stores an empty alignment with no pairs', async () => {
      await service.markUnaligned('show-1');

      expect(repository.save).toHaveBeenCalledWith(
        'show-1',
        {
          oursFingerprint: '',
          tmdbFingerprints: {},
          version: EPISODE_ALIGNMENT_VERSION,
          aired: 0,
          paired: 0,
        },
        [],
        now,
      );
      expect(metrics.recordCoverage).not.toHaveBeenCalled();
    });

    it('keeps an alignment sync already stored when TVMaze cannot find the show by IMDb id', async () => {
      repository.find.mockResolvedValue(currentStored(ours(2), tmdbEpisodes(2)));

      await service.markUnaligned('show-1');

      expect(repository.save).not.toHaveBeenCalled();
    });
  });

  describe('save', () => {
    const pending = (aired: number, paired: number) => ({
      alignment: {
        oursFingerprint: 'a',
        tmdbFingerprints: {},
        version: EPISODE_ALIGNMENT_VERSION,
        aired,
        paired,
      },
      records: [pair(1, 1001)],
    });

    it('stores the alignment and records the coverage', async () => {
      await service.save('show-1', pending(4, 3));

      expect(repository.save).toHaveBeenCalledWith(
        'show-1',
        pending(4, 3).alignment,
        pending(4, 3).records,
        now,
      );
      expect(metrics.recordCoverage).toHaveBeenCalledWith(0.75);
    });

    it('warns when fewer rows were stored than pairs', async () => {
      repository.save.mockResolvedValue(0);
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();

      await service.save('show-1', pending(4, 3));

      expect(warn).toHaveBeenCalledWith(
        expect.objectContaining({ showId: 'show-1', pairs: 1, stored: 0 }),
      );
      warn.mockRestore();
    });

    it('does not warn when every pair was stored', async () => {
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();

      await service.save('show-1', pending(4, 3));

      expect(warn).not.toHaveBeenCalled();
      warn.mockRestore();
    });

    it('skips the coverage metric when nothing has aired', async () => {
      await service.save('show-1', pending(0, 0));

      expect(repository.save).toHaveBeenCalledTimes(1);
      expect(metrics.recordCoverage).not.toHaveBeenCalled();
    });
  });

  describe('saveForShow', () => {
    it('saves under the show found by TMDB id', async () => {
      await service.saveForShow(1399, { alignment: { aired: 1, paired: 1 }, records: [] } as never);

      expect(repository.save).toHaveBeenCalledWith('show-1', expect.anything(), [], now);
    });

    it('does nothing when the show is not stored', async () => {
      repository.findShowId.mockResolvedValue(null);

      await service.saveForShow(1399, { alignment: { aired: 1, paired: 1 }, records: [] } as never);

      expect(repository.save).not.toHaveBeenCalled();
    });
  });
});
