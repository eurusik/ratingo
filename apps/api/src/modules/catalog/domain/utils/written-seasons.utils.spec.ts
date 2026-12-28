import type { NormalizedMedia, NormalizedSeason } from '@/modules/shared/contracts';

import { toWrittenSeasons } from './written-seasons.utils';

const season = (number: number, episodes: number[]): NormalizedSeason =>
  ({
    number,
    episodes: episodes.map((episode) => ({ number: episode, title: `Episode ${episode}` })),
  }) as NormalizedSeason;
const details = (seasons: NormalizedSeason[], totalSeasons?: number): NormalizedMedia['details'] =>
  ({ seasons, totalSeasons }) as NormalizedMedia['details'];

describe('toWrittenSeasons', () => {
  it('says nothing about episodes of a movie or a show sent without seasons', () => {
    expect(toWrittenSeasons(undefined)).toBeNull();
    expect(toWrittenSeasons(details([]))).toBeNull();
  });

  it('takes a season for complete only when it came with episodes', () => {
    expect(toWrittenSeasons(details([season(1, [1, 2]), season(2, [])], 2))).toMatchObject({
      episodes: [
        { seasonNumber: 1, episodeNumber: 1, originalTitle: null, airDate: null },
        { seasonNumber: 1, episodeNumber: 2, originalTitle: null, airDate: null },
      ],
      completeSeasons: [1],
      onlySeasonsLeft: [1, 2],
    });
  });

  it('knows which seasons are gone only when all of them came', () => {
    const seasons = [season(0, [1]), season(3, [1])];
    expect(toWrittenSeasons(details(seasons, 3))?.onlySeasonsLeft).toBeNull();
    expect(toWrittenSeasons(details(seasons, 1))?.onlySeasonsLeft).toEqual([0, 3]);
  });
});
