import { Test } from '@nestjs/testing';

import { MediaType } from '@/common/enums/media-type.enum';
import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';
import { PairMethod } from '@/modules/ingestion/domain/constants/episode-alignment.constants';
import { type EpisodePairRecord } from '@/modules/ingestion/domain/models/episode-alignment.model';
import { type NormalizedMedia } from '@/modules/ingestion/domain/models/normalized-media.model';
import { EPISODE_ORIGINAL_TITLES_REPOSITORY } from '@/modules/ingestion/domain/repositories/episode-original-titles.repository.interface';
import { CLOCK_PORT } from '@/modules/shared/clock';

import { EpisodeAlignmentService } from './episode-alignment.service';
import { EpisodeMergeService } from './episode-merge.service';
import { TmdbEpisodeSourcesService } from './tmdb-episode-sources.service';

const day = utcDateFromDayId;
const listed = (count: number, firstDayId: string) =>
  Array.from({ length: count }, (_, index) => ({
    number: index + 1,
    title: `Episode ${index + 1}`,
    airDate: addUtcDays(day(firstDayId), index),
  }));

describe('EpisodeMergeService', () => {
  let service: EpisodeMergeService;
  let align: jest.Mock;
  let findShowId: jest.Mock;
  let saveForShow: jest.Mock;
  let fetchEnglish: jest.Mock;
  let findStoredOriginals: jest.Mock;

  const show = (totalEpisodes: number): NormalizedMedia =>
    ({
      type: MediaType.SHOW,
      title: 'Будиночок на щастя',
      externalIds: { tmdbId: 195229 },
      details: {
        totalEpisodes,
        seasons: [{ number: 4, episodeCount: 3, episodes: listed(3, '20230301') }],
      },
    }) as unknown as NormalizedMedia;

  const record = (number: number, tmdbEpisodeId: number): EpisodePairRecord => ({
    seasonNumber: 4,
    number,
    tmdbEpisodeId,
    tmdbSeason: 4,
    tmdbNumber: number,
    part: 0,
    method: PairMethod.DATE,
    confidence: 1,
  });

  const tmdb = (count: number, extra: Record<string, unknown> = {}) =>
    Array.from({ length: count }, (_, index) => ({
      tmdbId: 7000 + index + 1,
      number: index + 1,
      title: `Серія ${index + 1}`,
      overview: `Опис ${index + 1}`,
      airDate: addUtcDays(day('20230301'), index),
      ...extra,
    }));

  beforeEach(async () => {
    align = jest.fn();
    findShowId = jest.fn().mockResolvedValue('show-1');
    saveForShow = jest.fn().mockResolvedValue(undefined);
    fetchEnglish = jest.fn().mockResolvedValue({ episodes: new Map(), failedSeasons: [] });
    findStoredOriginals = jest.fn().mockResolvedValue([]);
    const module = await Test.createTestingModule({
      providers: [
        EpisodeMergeService,
        { provide: EpisodeAlignmentService, useValue: { align, findShowId, saveForShow } },
        { provide: TmdbEpisodeSourcesService, useValue: { fetchEnglish } },
        { provide: CLOCK_PORT, useValue: { now: () => day('20261213') } },
        { provide: EPISODE_ORIGINAL_TITLES_REPOSITORY, useValue: { findStoredOriginals } },
      ],
    }).compile();
    service = module.get(EpisodeMergeService);
  });

  it('applies paired TMDB twins to our episodes', async () => {
    align.mockResolvedValue({
      records: [record(1, 7001), record(2, 7002), record(3, 7003)],
      localized: new Map([[4, tmdb(3)]]),
      english: new Map(),
      failedSeasons: [],
      pending: null,
    });

    const { media } = await service.merge(show(3), MediaType.SHOW);

    const episodes = media.details?.seasons?.[0].episodes ?? [];
    expect(episodes.map(({ overview }) => overview)).toEqual(['Опис 1', 'Опис 2', 'Опис 3']);
    expect(align).toHaveBeenCalledWith(
      expect.objectContaining({ showId: 'show-1', tmdbId: 195229, seasons: [4] }),
    );
  });

  it('counts the TMDB tail into the season and the show total', async () => {
    align.mockResolvedValue({
      records: [record(1, 7001), record(2, 7002), record(3, 7003)],
      localized: new Map([[4, tmdb(4)]]),
      english: new Map(),
      failedSeasons: [],
      pending: null,
    });

    const { media } = await service.merge(show(3), MediaType.SHOW);

    expect(media.details?.seasons?.[0].episodeCount).toBe(4);
    expect(media.details?.seasons?.[0].episodes).toHaveLength(4);
    expect(media.details?.totalEpisodes).toBe(4);
  });

  it('keeps the show total from the earlier steps when nothing was appended', async () => {
    align.mockResolvedValue({
      records: [record(1, 7001), record(2, 7002), record(3, 7003)],
      localized: new Map([[4, tmdb(3)]]),
      english: new Map(),
      failedSeasons: [],
      pending: null,
    });

    const { media } = await service.merge(show(208), MediaType.SHOW);

    expect(media.details?.totalEpisodes).toBe(208);
  });

  it('returns the pending alignment to be saved after the show is persisted', async () => {
    const pending = { alignment: { aired: 3, paired: 3 }, records: [] };
    align.mockResolvedValue({
      records: [],
      localized: new Map(),
      failedSeasons: [],
      pending,
    });

    const merged = await service.merge(show(3), MediaType.SHOW);

    expect(merged.alignment).toBe(pending);
  });

  it('returns the media unchanged with no alignment when the alignment fails', async () => {
    align.mockRejectedValue(new Error('TMDB is down'));
    const input = show(3);

    const merged = await service.merge(input, MediaType.SHOW);

    expect(merged.media.details?.seasons?.[0].episodes).toEqual(
      input.details?.seasons?.[0].episodes,
    );
    expect(merged.alignment).toBeNull();
    expect(merged.tmdbSeasons).toBeNull();
  });

  it('hands over the fetched TMDB seasons and only those TMDB failed to give', async () => {
    const localized = new Map([[4, tmdb(3)]]);
    align.mockResolvedValue({
      records: [record(1, 7001)],
      localized,
      english: new Map(),
      failedSeasons: [5, 4],
      pending: null,
    });

    const { tmdbSeasons } = await service.merge(show(3), MediaType.SHOW);

    expect(tmdbSeasons).toEqual({
      episodes: localized,
      failedSeasons: [5],
      pairs: [record(1, 7001)],
    });
  });

  it('leaves movies alone', async () => {
    const input = show(3);

    const merged = await service.merge(input, MediaType.MOVIE);

    expect(merged).toEqual({ media: input, alignment: null, tmdbSeasons: null });
    expect(align).not.toHaveBeenCalled();
  });

  it('does not throw when saving the alignment fails', async () => {
    saveForShow.mockRejectedValue(new Error('db down'));

    await expect(service.saveAlignment(195229, {} as never)).resolves.toBeUndefined();
  });

  describe('original episode names', () => {
    const aired = day('20261201');
    const tmdbOnlyShow = {
      type: MediaType.SHOW,
      externalIds: { tmdbId: 1399 },
      details: {
        seasons: [
          {
            number: 1,
            episodes: [
              { tmdbId: 63056, number: 1, title: 'Зима близько', airDate: aired },
              {
                tmdbId: 63057,
                number: 2,
                title: 'Королівський тракт',
                originalTitle: 'Kept',
                airDate: aired,
              },
            ],
          },
        ],
      },
    } as unknown as NormalizedMedia;

    it('adds the English TMDB name to a new aired TMDB episode', async () => {
      fetchEnglish.mockResolvedValue({
        episodes: new Map([[1, [{ tmdbId: 63056, number: 1, title: 'Winter Is Coming' }]]]),
        failedSeasons: [],
      });

      const { media } = await service.merge(tmdbOnlyShow, MediaType.SHOW);

      expect(fetchEnglish).toHaveBeenCalledWith(1399, [1]);
      expect(media.details?.seasons?.[0].episodes.map((e) => e.originalTitle)).toEqual([
        'Winter Is Coming',
        'Kept',
      ]);
    });

    it('reuses stored originals and asks TMDB nothing when they are complete', async () => {
      findStoredOriginals.mockResolvedValue([
        { tmdbId: 63056, originalTitle: 'Winter Is Coming', originalTitleLanguage: 'en' },
        { tmdbId: 63057, originalTitle: 'The Kingsroad', originalTitleLanguage: 'en' },
      ]);

      const { media } = await service.merge(tmdbOnlyShow, MediaType.SHOW);

      expect(fetchEnglish).not.toHaveBeenCalled();
      expect(media.details?.seasons?.[0].episodes[0].originalTitle).toBe('Winter Is Coming');
    });

    it('asks TMDB nothing and reads nothing for a TVMaze-only show', async () => {
      align.mockResolvedValue({
        records: [record(1, 7001), record(2, 7002), record(3, 7003)],
        localized: new Map([[4, tmdb(3)]]),
        english: new Map(),
        failedSeasons: [],
        pending: null,
      });

      await service.merge(show(3), MediaType.SHOW);

      expect(findStoredOriginals).not.toHaveBeenCalled();
      expect(fetchEnglish).not.toHaveBeenCalled();
    });

    it('reuses English names fetched during alignment instead of asking TMDB again', async () => {
      align.mockResolvedValue({
        records: [record(1, 7001), record(2, 7002), record(3, 7003)],
        localized: new Map([[4, tmdb(4)]]),
        english: new Map([[4, tmdb(4, { title: 'The Fourth' })]]),
        failedSeasons: [],
        pending: null,
      });

      const { media } = await service.merge(show(3), MediaType.SHOW);

      expect(fetchEnglish).not.toHaveBeenCalled();
      const tail = media.details?.seasons?.[0].episodes[3];
      expect(tail).toMatchObject({ originalTitle: 'The Fourth', originalTitleLanguage: 'en' });
    });

    it('asks TMDB only for the seasons alignment did not fetch', async () => {
      fetchEnglish.mockResolvedValue({
        episodes: new Map([[1, [{ tmdbId: 63056, number: 1, title: 'Winter Is Coming' }]]]),
        failedSeasons: [],
      });

      await service.merge(tmdbOnlyShow, MediaType.SHOW);

      expect(fetchEnglish).toHaveBeenCalledWith(1399, [1]);
    });

    it('labels TVMaze names with the show language and English fills with en', async () => {
      align.mockResolvedValue({
        records: [record(1, 7001), record(2, 7002), record(3, 7003)],
        localized: new Map([[4, tmdb(4)]]),
        english: new Map([[4, tmdb(4, { title: 'The Fourth' })]]),
        failedSeasons: [],
        pending: null,
      });
      const tvMazeShow = show(3);
      const [season] = tvMazeShow.details?.seasons ?? [];
      season.episodes = season.episodes.map((episode) => ({
        ...episode,
        originalTitle: `오리지널 ${episode.number}`,
      }));

      const { media } = await service.merge(
        { ...tvMazeShow, originalLanguage: 'ko' },
        MediaType.SHOW,
      );

      expect(
        media.details?.seasons?.[0].episodes.map((e) => [e.originalTitle, e.originalTitleLanguage]),
      ).toEqual([
        ['오리지널 1', 'ko'],
        ['오리지널 2', 'ko'],
        ['오리지널 3', 'ko'],
        ['The Fourth', 'en'],
      ]);
    });

    it('keeps the episodes as they are when the English request fails', async () => {
      fetchEnglish.mockRejectedValue(new Error('TMDB down'));

      const { media } = await service.merge(tmdbOnlyShow, MediaType.SHOW);

      expect(media.details?.seasons?.[0].episodes.map((e) => e.title)).toEqual([
        'Зима близько',
        'Королівський тракт',
      ]);
    });
  });
});
