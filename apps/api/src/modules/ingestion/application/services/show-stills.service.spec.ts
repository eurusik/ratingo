import { ExternalApiException } from '@/common/exceptions/external-api.exception';

import { ShowStillsService } from './show-stills.service';

const NOW = new Date('2027-01-01T12:00:00Z');
const AIRED = { title: 'Серія', airDate: new Date('2020-05-01T12:00:00Z'), airDateDayOnly: true };
const SEASONS = {
  episodes: new Map([[1, [{ ...AIRED, tmdbId: 71, number: 14, stillPath: '/a.jpg' }]]]),
  failedSeasons: [],
};
const PAIR = { tmdbEpisodeId: 71, seasonNumber: 2, number: 1 };

function build({ showId = 'show-1' as string | null, pairs = [PAIR] } = {}) {
  const fetchLocalized = jest.fn().mockResolvedValue(SEASONS);
  const alignments = {
    findShowId: jest.fn().mockResolvedValue(showId),
    find: jest.fn().mockResolvedValue({ pairs }),
  };
  const service = new ShowStillsService({ fetchLocalized } as never, alignments as never, {
    now: () => NOW,
  });
  return { fetchLocalized, alignments, service };
}

describe('ShowStillsService', () => {
  it('names an episode as our list does, not as TMDB numbers it', async () => {
    const { fetchLocalized, service } = build();

    const stills = await service.fetch(1399);

    expect(fetchLocalized).toHaveBeenCalledWith(1399, [1]);
    expect(stills).toEqual([
      { path: '/a.jpg', width: null, height: null, episode: { seasonNumber: 2, number: 1 } },
    ]);
  });

  it('uses the numbers of TMDB for a show that is not stored yet', async () => {
    const { alignments, service } = build({ showId: null });

    const [still] = await service.fetch(1399);

    expect(still.episode).toEqual({ seasonNumber: 1, number: 14 });
    expect(alignments.find).not.toHaveBeenCalled();
  });

  it('gives no list when TMDB did not answer for every season', () => {
    const { service } = build();

    expect(() => service.collect(1399, { ...SEASONS, failedSeasons: [2], pairs: [] })).toThrow(
      ExternalApiException,
    );
  });
});
