import { Test } from '@nestjs/testing';

import { MediaType } from '@/common/enums/media-type.enum';
import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';
import { type NormalizedMedia } from '@/modules/ingestion/domain/models/normalized-media.model';
import { CLOCK_PORT } from '@/modules/shared/clock';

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
  let fetch: jest.Mock;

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

  beforeEach(async () => {
    fetch = jest.fn();
    const module = await Test.createTestingModule({
      providers: [
        EpisodeMergeService,
        { provide: TmdbEpisodeSourcesService, useValue: { fetch } },
        { provide: CLOCK_PORT, useValue: { now: () => day('20261213') } },
      ],
    }).compile();
    service = module.get(EpisodeMergeService);
  });

  it('counts the TMDB tail into the season and the show total', async () => {
    fetch.mockResolvedValue({
      episodes: {
        localized: new Map([
          [
            4,
            [
              ...listed(3, '20230301'),
              { tmdbId: 6070897, number: 4, title: 'Серія 4', airDate: day('20230305') },
            ],
          ],
        ]),
        english: new Map(),
      },
      failedSeasons: [],
    });

    const merged = await service.merge(show(3), MediaType.SHOW);

    expect(merged.details?.seasons?.[0].episodeCount).toBe(4);
    expect(merged.details?.seasons?.[0].episodes).toHaveLength(4);
    expect(merged.details?.totalEpisodes).toBe(4);
  });

  it('keeps the show total from the earlier steps when nothing was appended', async () => {
    fetch.mockResolvedValue({
      episodes: { localized: new Map([[4, listed(3, '20230301')]]), english: new Map() },
      failedSeasons: [],
    });

    const merged = await service.merge(show(208), MediaType.SHOW);

    expect(merged.details?.totalEpisodes).toBe(208);
  });
});
