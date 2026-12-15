import fc from 'fast-check';

import { addUtcDays, formatUtcDayId, utcDateFromDayId } from '@/common/utils/date.util';

import {
  appendTmdbTails,
  fillSeasonAirDates,
  latestAiredDate,
  mergeTmdbEpisodeDetails,
  regularEpisodeTotal,
} from './episode-sync-merge';
import { type TmdbSeasonEpisodes } from './models/episode-sources.model';
import { type NormalizedEpisode } from './models/normalized-media.model';

const day = utcDateFromDayId;
const at = (dayId: string, hour: number): Date => addUtcDays(day(dayId), hour / 24);
const NOW = at('20261127', 12);
const NOW_MS = NOW.getTime();
const sources = (localized: [number, NormalizedEpisode[]][]): TmdbSeasonEpisodes => ({
  localized: new Map(localized),
  english: new Map(),
});

describe('mergeTmdbEpisodeDetails', () => {
  it('takes each Ukrainian text separately and fills what TVMaze lacks from TMDB', () => {
    const [season] = mergeTmdbEpisodeDetails(
      [
        {
          number: 1,
          episodes: [
            { number: 1, title: 'Pilot', overview: 'English one', runtime: 50 },
            {
              number: 2,
              title: 'Second',
              overview: 'English two',
              stillPath: 'https://tvmaze/2.jpg',
            },
            { number: 3, title: 'Third', overview: null },
          ],
        },
      ],
      sources([
        [
          1,
          [
            { number: 1, title: 'Пілот', overview: '', runtime: 22, stillPath: '/1.jpg' },
            { number: 2, title: 'Серія 2', overview: 'Другий опис', stillPath: '/2.jpg' },
            { number: 3, title: 'Серія 3', overview: null, rating: 7.5, airDate: day('20020517') },
          ],
        ],
      ]),
      NOW_MS,
    );

    expect(season.episodes).toEqual([
      {
        number: 1,
        title: 'Пілот',
        overview: 'English one',
        airDate: null,
        runtime: 50,
        stillPath: '/1.jpg',
        rating: null,
      },
      {
        number: 2,
        title: 'Second',
        overview: 'Другий опис',
        airDate: null,
        runtime: null,
        stillPath: 'https://tvmaze/2.jpg',
        rating: null,
      },
      {
        number: 3,
        title: 'Third',
        overview: null,
        airDate: day('20020517'),
        runtime: null,
        stillPath: null,
        rating: 7.5,
      },
    ]);
  });

  it('keeps the TVMaze air time when both sources date the episode', () => {
    const evening = at('20260116', 2);
    const [season] = mergeTmdbEpisodeDetails(
      [{ number: 1, episodes: [{ number: 1, title: 'Pilot', airDate: evening }] }],
      sources([[1, [{ number: 1, title: 'Серія 1', airDate: day('20260115') }]]]),
      NOW_MS,
    );

    expect(season.episodes[0].airDate).toBe(evening);
  });

  it.each([
    ['in the future', day('20261205')],
    ['today', day('20261127')],
    ['yesterday', day('20261126')],
  ])('leaves an undated TVMaze episode undated when the TMDB date is %s', (_case, tmdbDate) => {
    const [season] = mergeTmdbEpisodeDetails(
      [{ number: 1, episodes: [{ number: 1, title: 'Finale', airDate: null }] }],
      sources([[1, [{ number: 1, title: 'Серія 1', airDate: tmdbDate }]]]),
      NOW_MS,
    );

    expect(season.episodes[0].airDate).toBeNull();
  });

  it('takes a TMDB date for an undated episode once it is safely in the past', () => {
    const [season] = mergeTmdbEpisodeDetails(
      [{ number: 1, episodes: [{ number: 1, title: 'Finale', airDate: null }] }],
      sources([[1, [{ number: 1, title: 'Серія 1', airDate: day('20261124') }]]]),
      NOW_MS,
    );

    expect(season.episodes[0].airDate).toEqual(day('20261124'));
  });

  it('marks the date day-only only when it came from TMDB', () => {
    const evening = at('20261120', 2);
    const tmdbDay = at('20261124', 12);
    const [season] = mergeTmdbEpisodeDetails(
      [
        {
          number: 1,
          episodes: [
            { number: 1, title: 'Pilot', airDate: evening, airDateDayOnly: false },
            { number: 2, title: 'Finale', airDate: null, airDateDayOnly: false },
          ],
        },
      ],
      sources([
        [
          1,
          [
            { number: 1, title: 'Серія 1', airDate: at('20261119', 12), airDateDayOnly: true },
            { number: 2, title: 'Серія 2', airDate: tmdbDay, airDateDayOnly: true },
          ],
        ],
      ]),
      NOW_MS,
    );

    expect(
      season.episodes.map(({ airDate, airDateDayOnly }) => ({ airDate, airDateDayOnly })),
    ).toEqual([
      { airDate: evening, airDateDayOnly: false },
      { airDate: tmdbDay, airDateDayOnly: true },
    ]);
  });

  it('leaves seasons and episodes TMDB does not know about', () => {
    const seasons = [
      { number: 1, episodes: [{ number: 9, title: 'Finale' }] },
      { number: 2, episodes: [{ number: 1, title: 'Return' }] },
    ];

    expect(
      mergeTmdbEpisodeDetails(seasons, sources([[1, [{ number: 1, title: 'Пілот' }]]]), NOW_MS),
    ).toEqual(seasons);
  });

  it('never drops a still, runtime or rating that either source has for a paired episode', () => {
    const optional = <T>(value: fc.Arbitrary<T>): fc.Arbitrary<T | null> =>
      fc.option(value, { nil: null });
    const details = fc.record({
      stillPath: optional(fc.string({ minLength: 1 })),
      runtime: optional(fc.integer({ min: 1, max: 300 })),
      rating: optional(fc.double({ min: 0.1, max: 10, noNaN: true })),
    });

    fc.assert(
      fc.property(details, details, (ours, tmdb) => {
        const [season] = mergeTmdbEpisodeDetails(
          [{ number: 1, episodes: [{ number: 1, title: 'Pilot', ...ours }] }],
          sources([[1, [{ number: 1, title: 'Серія 1', ...tmdb }]]]),
          NOW_MS,
        );
        const merged = season.episodes[0];
        expect(merged.stillPath).toBe(ours.stillPath ?? tmdb.stillPath);
        expect(merged.runtime).toBe(ours.runtime ?? tmdb.runtime);
        expect(merged.rating).toBe(ours.rating ?? tmdb.rating);
      }),
    );
  });
});

describe('fillSeasonAirDates', () => {
  it('dates a season by its first aired episode only when TMDB gave the season no date', () => {
    const tmdbDate = day('20200101');
    const seasons = fillSeasonAirDates([
      {
        number: 1,
        airDate: tmdbDate,
        episodes: [{ number: 1, title: 'A', airDate: day('20200201') }],
      },
      {
        number: 2,
        airDate: null,
        episodes: [
          { number: 2, title: 'B', airDate: day('20210308') },
          { number: 1, title: 'A', airDate: day('20210301') },
          { number: 3, title: 'C', airDate: null },
        ],
      },
      { number: 3, episodes: [{ number: 1, title: 'TBA', airDate: null }] },
    ]);

    expect(seasons.map((season) => season.airDate)).toEqual([tmdbDate, day('20210301'), undefined]);
  });
});

describe('latestAiredDate', () => {
  it('takes the latest aired regular episode and ignores specials and future episodes', () => {
    expect(
      latestAiredDate(
        [
          { number: 0, episodes: [{ number: 1, title: 'Special', airDate: day('20261120') }] },
          {
            number: 1,
            episodes: [
              { number: 1, title: 'A', airDate: day('20261101') },
              { number: 2, title: 'B', airDate: day('20261110') },
              { number: 3, title: 'C', airDate: day('20261204') },
              { number: 4, title: 'D', airDate: null },
            ],
          },
        ],
        NOW_MS,
      ),
    ).toEqual(day('20261110'));
  });

  it('has no date when nothing has aired', () => {
    expect(
      latestAiredDate(
        [{ number: 1, episodes: [{ number: 1, title: 'A', airDate: null }] }],
        NOW_MS,
      ),
    ).toBeNull();
  });
});

describe('appendTmdbTails', () => {
  const tvMaze = (count: number, firstDayId: string, stepDays: number): NormalizedEpisode[] =>
    Array.from({ length: count }, (_, index) => ({
      number: index + 1,
      title: `Серия ${index + 1}`,
      airDate: addUtcDays(day(firstDayId), index * stepDays),
    }));
  const tmdb = (numbers: number[], dayIds: (string | null)[]): NormalizedEpisode[] =>
    numbers.map((number, index) => ({
      tmdbId: 6_070_000 + number,
      number,
      title: `Серія ${number}`,
      airDate: dayIds[index] ? day(dayIds[index]) : null,
    }));

  it('keeps the episodes TMDB lists past the end of a TVMaze season and counts them', () => {
    const season4 = { number: 4, episodeCount: 26, episodes: tvMaze(26, '20230201', 1) };
    const season5 = { number: 5, episodeCount: 32, episodes: tvMaze(32, '20240325', 1) };
    const tmdbSeason4 = [
      ...tmdb(
        Array.from({ length: 26 }, (_, index) => index + 1),
        Array.from({ length: 26 }, () => '20230201'),
      ),
      ...tmdb(
        [27, 28, 29, 30, 31, 32],
        ['20230228', '20230228', '20230301', '20230302', '20230302', '20230303'],
      ),
    ];

    const { seasons, appended } = appendTmdbTails([season4, season5], new Map([[4, tmdbSeason4]]));

    expect(appended).toBe(6);
    expect(seasons[0].episodes.map(({ number }) => number)).toEqual(
      Array.from({ length: 32 }, (_, index) => index + 1),
    );
    expect(seasons[0].episodeCount).toBe(32);
    expect(seasons[0].episodes[26]).toMatchObject({ number: 27, tmdbId: 6_070_027 });
    expect(seasons[1]).toBe(season5);
    expect(regularEpisodeTotal(seasons)).toBe(64);
  });

  it('adds no tail to a season whose TVMaze episodes merge TMDB segments', () => {
    const season1 = {
      number: 1,
      episodeCount: 2,
      episodes: [
        { number: 1, title: "Downtown as Fruits / Eugene's Bike", airDate: day('19961007') },
        { number: 2, title: "Arnold's Valentine", airDate: day('19970210') },
      ],
    };

    const { seasons, appended } = appendTmdbTails(
      [season1],
      new Map([[1, tmdb([1, 2, 3, 4], ['19961007', '19961007', '19970210', '19970214'])]]),
    );

    expect(appended).toBe(0);
    expect(seasons[0]).toBe(season1);
  });

  it('keeps a daily tail that airs the day after the last TVMaze episode', () => {
    const season = { number: 1, episodeCount: 3, episodes: tvMaze(3, '20261201', 1) };

    const { seasons } = appendTmdbTails(
      [season],
      new Map([
        [1, tmdb([1, 2, 3, 4, 5], ['20261201', '20261202', '20261203', '20261204', '20261205'])],
      ]),
    );

    expect(seasons[0].episodes.map(({ number }) => number)).toEqual([1, 2, 3, 4, 5]);
  });

  it('keeps the TMDB episodes of a new show TVMaze lists only the first two of', () => {
    const season = { number: 1, episodeCount: 2, episodes: tvMaze(2, '20261201', 7) };
    const weekly = Array.from({ length: 8 }, (_, index) => index + 1);

    const { seasons, appended } = appendTmdbTails(
      [season],
      new Map([
        [
          1,
          tmdb(
            weekly,
            weekly.map((number) => formatUtcDayId(addUtcDays(day('20261201'), (number - 1) * 7))),
          ),
        ],
      ]),
    );

    expect(appended).toBe(6);
    expect(seasons[0].episodeCount).toBe(8);
  });

  it('keeps nothing when the tail outgrows both the TVMaze season and a usual season, as for a daily show TVMaze lists in part', () => {
    const season = { number: 1, episodeCount: 9, episodes: tvMaze(9, '20261201', 1) };
    const daily = Array.from({ length: 312 }, (_, index) => index + 1);

    const { seasons, appended } = appendTmdbTails(
      [season],
      new Map([
        [
          1,
          tmdb(
            daily,
            daily.map((number) => formatUtcDayId(addUtcDays(day('20261201'), number - 1))),
          ),
        ],
      ]),
    );

    expect(appended).toBe(0);
    expect(seasons[0]).toBe(season);
  });

  it('drops tail episodes that air with another season, so a season TVMaze split is not duplicated', () => {
    const season2 = { number: 2, episodeCount: 2, episodes: tvMaze(2, '20140101', 7) };
    const season3 = { number: 3, episodeCount: 2, episodes: tvMaze(2, '20140115', 7) };

    const { seasons, appended } = appendTmdbTails(
      [season2, season3],
      new Map([[2, tmdb([1, 2, 3, 4], ['20140101', '20140108', '20140115', '20140122'])]]),
    );

    expect(appended).toBe(0);
    expect(seasons[0]).toBe(season2);
  });

  it('drops undated tail episodes and ones dated before the last TVMaze episode', () => {
    const season = { number: 1, episodeCount: 2, episodes: tvMaze(2, '20261201', 7) };

    const { appended } = appendTmdbTails(
      [season],
      new Map([[1, tmdb([1, 2, 3, 4], ['20261201', '20261208', null, '20261205'])]]),
    );

    expect(appended).toBe(0);
  });

  it('leaves specials and seasons TMDB does not list longer untouched', () => {
    const specials = { number: 0, episodes: tvMaze(1, '20261201', 1) };
    const season = { number: 1, episodeCount: 2, episodes: tvMaze(2, '20261201', 1) };

    const { seasons, appended } = appendTmdbTails(
      [specials, season],
      new Map([
        [0, tmdb([1, 2], ['20261201', '20261210'])],
        [1, tmdb([1, 2], ['20261201', '20261202'])],
      ]),
    );

    expect(appended).toBe(0);
    expect(seasons).toEqual([specials, season]);
  });
});

describe('appendTmdbTails properties', () => {
  const dated = (dayOffset: number): Date => addUtcDays(day('20260101'), dayOffset);
  const seasonArb = fc
    .record({
      listed: fc.integer({ min: 1, max: 8 }),
      tmdbExtra: fc.integer({ min: 0, max: 30 }),
      offsets: fc.array(fc.integer({ min: -30, max: 60 }), { minLength: 38, maxLength: 38 }),
    })
    .map(({ listed, tmdbExtra, offsets }) => ({
      season: {
        number: 1,
        episodeCount: listed,
        episodes: Array.from({ length: listed }, (_, index) => ({
          number: index + 1,
          title: `E${index + 1}`,
          airDate: dated(index),
        })),
      },
      tmdb: Array.from({ length: listed + tmdbExtra }, (_, index) => ({
        tmdbId: index + 1,
        number: index + 1,
        title: `Серія ${index + 1}`,
        airDate: dated(offsets[index]),
      })),
    }));

  it('keeps every TVMaze episode, never repeats a number and counts at least what it lists', () => {
    fc.assert(
      fc.property(seasonArb, ({ season, tmdb }) => {
        const { seasons, appended } = appendTmdbTails([season], new Map([[1, tmdb]]));
        const numbers = seasons[0].episodes.map(({ number }) => number);

        expect(seasons[0].episodes.slice(0, season.episodes.length)).toEqual(season.episodes);
        expect(new Set(numbers).size).toBe(numbers.length);
        expect(numbers).toHaveLength(season.episodes.length + appended);
        expect(appended).toBeLessThanOrEqual(Math.max(season.episodes.length, 13));
        expect(seasons[0].episodeCount).toBeGreaterThanOrEqual(numbers.length);
      }),
    );
  });
});
