import { Test } from '@nestjs/testing';

import { MediaType } from '@/common/enums/media-type.enum';
import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';
import { PairMethod } from '@/modules/ingestion/domain/constants/episode-alignment.constants';
import { type EpisodePairRecord } from '@/modules/ingestion/domain/models/episode-alignment.model';
import { type NormalizedMedia } from '@/modules/ingestion/domain/models/normalized-media.model';
import { CLOCK_PORT } from '@/modules/shared/clock';

import { EpisodeAlignmentService } from './episode-alignment.service';
import { EpisodeMergeService } from './episode-merge.service';

const day = utcDateFromDayId;
const listed = (count: number, firstDayId: string) =>
  Array.from({ length: count }, (_, index) => ({
    number: index + 1,
    title: `Episode ${index + 1}`,
    airDate: addUtcDays(day(firstDayId), index),
  }));

describe('EpisodeMergeService', () => {
  let service: EpisodeMergeService;
  let resolve: jest.Mock;
  let findShowId: jest.Mock;
  let saveForShow: jest.Mock;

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
    resolve = jest.fn();
    findShowId = jest.fn().mockResolvedValue('show-1');
    saveForShow = jest.fn().mockResolvedValue(undefined);
    const module = await Test.createTestingModule({
      providers: [
        EpisodeMergeService,
        { provide: EpisodeAlignmentService, useValue: { resolve, findShowId, saveForShow } },
        { provide: CLOCK_PORT, useValue: { now: () => day('20261213') } },
      ],
    }).compile();
    service = module.get(EpisodeMergeService);
  });

  it('applies paired TMDB twins to our episodes', async () => {
    resolve.mockResolvedValue({
      records: [record(1, 7001), record(2, 7002), record(3, 7003)],
      localized: new Map([[4, tmdb(3)]]),
      failedSeasons: [],
      pending: null,
    });

    const { media } = await service.merge(show(3), MediaType.SHOW);

    const episodes = media.details?.seasons?.[0].episodes ?? [];
    expect(episodes.map(({ overview }) => overview)).toEqual(['Опис 1', 'Опис 2', 'Опис 3']);
    expect(resolve).toHaveBeenCalledWith(
      expect.objectContaining({ showId: 'show-1', tmdbId: 195229, seasons: [4] }),
    );
  });

  it('counts the TMDB tail into the season and the show total', async () => {
    resolve.mockResolvedValue({
      records: [record(1, 7001), record(2, 7002), record(3, 7003)],
      localized: new Map([[4, tmdb(4)]]),
      failedSeasons: [],
      pending: null,
    });

    const { media } = await service.merge(show(3), MediaType.SHOW);

    expect(media.details?.seasons?.[0].episodeCount).toBe(4);
    expect(media.details?.seasons?.[0].episodes).toHaveLength(4);
    expect(media.details?.totalEpisodes).toBe(4);
  });

  it('keeps the show total from the earlier steps when nothing was appended', async () => {
    resolve.mockResolvedValue({
      records: [record(1, 7001), record(2, 7002), record(3, 7003)],
      localized: new Map([[4, tmdb(3)]]),
      failedSeasons: [],
      pending: null,
    });

    const { media } = await service.merge(show(208), MediaType.SHOW);

    expect(media.details?.totalEpisodes).toBe(208);
  });

  it('returns the pending alignment to be saved after the show is persisted', async () => {
    const pending = { alignment: { aired: 3, paired: 3 }, records: [] };
    resolve.mockResolvedValue({
      records: [],
      localized: new Map(),
      failedSeasons: [],
      pending,
    });

    const merged = await service.merge(show(3), MediaType.SHOW);

    expect(merged.alignment).toBe(pending);
  });

  it('returns the media unchanged with no alignment when the alignment fails', async () => {
    resolve.mockRejectedValue(new Error('TMDB is down'));
    const input = show(3);

    const merged = await service.merge(input, MediaType.SHOW);

    expect(merged.media.details?.seasons?.[0].episodes).toEqual(
      input.details?.seasons?.[0].episodes,
    );
    expect(merged.alignment).toBeNull();
  });

  it('leaves movies alone', async () => {
    const input = show(3);

    const merged = await service.merge(input, MediaType.MOVIE);

    expect(merged).toEqual({ media: input, alignment: null });
    expect(resolve).not.toHaveBeenCalled();
  });

  it('does not throw when saving the alignment fails', async () => {
    saveForShow.mockRejectedValue(new Error('db down'));

    await expect(service.saveAlignment(195229, {} as never)).resolves.toBeUndefined();
  });
});
