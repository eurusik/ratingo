import { middayUtcOfCalendarDate } from '@/common/utils/date.util';
import type { EpisodePlace, NormalizedMedia, NormalizedSeason } from '@/modules/shared/contracts';

import { losesAiredEpisodes, placesOutlivingSync, toWrittenSeasons } from './written-seasons.utils';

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

  it('calls no season complete or gone when unlisted episodes stay', () => {
    expect(
      toWrittenSeasons(details([season(1, [1, 2])], 1), { keepsUnlisted: true }),
    ).toMatchObject({ completeSeasons: [], onlySeasonsLeft: null });
  });
});

describe('losesAiredEpisodes', () => {
  const NOW = middayUtcOfCalendarDate('2026-12-31');
  const AIRED = middayUtcOfCalendarDate('2026-01-01');
  const FUTURE = middayUtcOfCalendarDate('2027-02-01');
  const aired = (
    number: number,
    episodes: number[],
    airDate: Date | null = AIRED,
  ): NormalizedSeason => ({
    ...season(number, []),
    episodes: episodes.map((episode) => ({
      number: episode,
      title: `Episode ${episode}`,
      airDate,
      airDateDayOnly: true,
    })),
  });
  const places = (seasonNumber: number, numbers: number[]): EpisodePlace[] =>
    numbers.map((number) => ({ seasonNumber, number }));

  it('notices a shorter list of a season', () => {
    expect(losesAiredEpisodes(details([aired(1, [1, 2])], 1), places(1, [1, 2, 3]), NOW)).toBe(
      true,
    );
  });

  it('notices a whole season that is gone', () => {
    const stored = [...places(1, [1]), ...places(2, [1, 2])];
    expect(losesAiredEpisodes(details([aired(1, [1])], 1), stored, NOW)).toBe(true);
  });

  it('leaves alone seasons that came without episodes or not at all', () => {
    const stored = [...places(1, [1, 2]), ...places(2, [1])];
    expect(losesAiredEpisodes(details([aired(1, [])], 2), stored, NOW)).toBe(false);
  });

  it('lets as many new episodes replace the old ones', () => {
    expect(losesAiredEpisodes(details([aired(1, [3, 4])], 1), places(1, [1, 2]), NOW)).toBe(false);
  });

  it('does not count episodes that have not aired as a replacement', () => {
    const sent = [aired(1, [1]), aired(2, [1, 2], FUTURE)];
    expect(losesAiredEpisodes(details(sent, 2), places(1, [1, 2]), NOW)).toBe(true);
  });

  it('keeps counting an episode whose date the source no longer names', () => {
    expect(losesAiredEpisodes(details([aired(1, [1, 2], null)], 1), places(1, [1, 2]), NOW)).toBe(
      false,
    );
  });

  it('follows renumbered episodes to their new season', () => {
    const sent = {
      ...details([aired(1, [1]), aired(2, [1])], 2),
      renumberedEpisodes: [
        {
          from: { seasonNumber: 1, number: 2 },
          to: { seasonNumber: 2, number: 1 },
          airDate: AIRED,
        },
      ],
    };
    expect(losesAiredEpisodes(sent, places(1, [1, 2]), NOW)).toBe(false);
    expect(losesAiredEpisodes(sent, places(1, [1, 2, 3]), NOW)).toBe(true);
  });

  it('has nothing to lose without a list of seasons', () => {
    expect(losesAiredEpisodes(undefined, places(1, [1]), NOW)).toBe(false);
    expect(losesAiredEpisodes(details([]), places(1, [1]), NOW)).toBe(false);
  });
});

describe('placesOutlivingSync', () => {
  it('names the moved episodes and the listed ones of the seasons they leave', () => {
    const place = (seasonNumber: number, number: number): EpisodePlace => ({
      seasonNumber,
      number,
    });
    const moves = [
      { from: place(2, 3), to: place(3, 1), airDate: middayUtcOfCalendarDate('2020-01-01') },
    ];

    expect(placesOutlivingSync([season(1, [1]), season(2, [1, 2]), season(3, [1])], moves)).toEqual(
      [place(2, 3), place(2, 1), place(2, 2)],
    );
  });
});
