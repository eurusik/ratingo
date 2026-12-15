import * as fc from 'fast-check';

import { MS_PER_DAY } from '@/common/constants';
import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';

import { MAX_PAIRED_AIR_DATE_GAP_DAYS } from './constants/episode-details.constants';
import {
  pairTmdbEpisodes,
  renumberedSeasons,
  seasonsNeedingEnglishTitles,
  segmentTitles,
  storedSeasonEpisodes,
  tvMazeSeasonEpisodes,
} from './episode-pairing';
import { type StoredEpisode } from './models/episode-details.model';
import { type PairableEpisode, type TmdbSeasonEpisodes } from './models/episode-sources.model';
import { type NormalizedEpisode } from './models/normalized-media.model';

const day = utcDateFromDayId;
const sources = (
  localized: [number, NormalizedEpisode[]][],
  english: [number, NormalizedEpisode[]][] = [],
): TmdbSeasonEpisodes => ({ localized: new Map(localized), english: new Map(english) });
const placeholders = (count: number): NormalizedEpisode[] =>
  Array.from({ length: count }, (_, index) => ({ number: index + 1, title: 'Серія' }));
const pairedNumbers = (pairs: Map<number, NormalizedEpisode>): [number, number][] =>
  [...pairs].map(([ours, tmdb]) => [ours, tmdb.number]);

describe('season episode counts', () => {
  it('groups the regular seasons that have TVMaze episodes', () => {
    const returning = [
      { number: 1, title: 'Return' },
      { number: 2, title: 'Again' },
    ];
    expect(
      tvMazeSeasonEpisodes([
        { number: 0, episodes: [{ number: 1, title: 'Special' }] },
        { number: 1, episodes: [{ tmdbId: 9, number: 1, title: 'Пілот' }] },
        { number: 2, episodes: returning },
        { number: 3, episodes: [] },
      ]),
    ).toEqual(new Map([[2, returning]]));
  });

  it('groups every stored episode of the seasons it asks TMDB about', () => {
    const stored = (seasonNumber: number, number: number): StoredEpisode => ({
      id: `s${seasonNumber}e${number}`,
      seasonNumber,
      number,
      title: null,
      overview: null,
      airDate: null,
      runtime: null,
      stillPath: null,
      rating: null,
    });

    expect(
      storedSeasonEpisodes([stored(1, 1), stored(1, 2), stored(2, 1), stored(3, 1)], [1, 3, 4]),
    ).toEqual(
      new Map([
        [1, [stored(1, 1), stored(1, 2)]],
        [3, [stored(3, 1)]],
        [4, []],
      ]),
    );
  });

  it('flags seasons TMDB numbers with a different episode count', () => {
    expect(
      renumberedSeasons(
        new Map([
          [1, placeholders(2)],
          [3, placeholders(37)],
          [4, placeholders(5)],
        ]),
        new Map([
          [1, placeholders(2)],
          [3, placeholders(40)],
        ]),
      ),
    ).toEqual([3]);
  });
});

describe('pairTmdbEpisodes', () => {
  it('pairs by number when both sources count the season the same', () => {
    const pairs = pairTmdbEpisodes(
      1,
      [
        { number: 1, title: 'Pilot' },
        { number: 2, title: 'Second' },
      ],
      sources([[1, placeholders(2)]]),
    );

    expect(pairedNumbers(pairs)).toEqual([
      [1, 1],
      [2, 2],
    ]);
  });

  it('drops a number pair whose air dates are more than two days apart', () => {
    const pairs = pairTmdbEpisodes(
      1,
      [
        { number: 1, title: 'Pilot', airDate: day('20260101') },
        { number: 2, title: 'Second', airDate: day('20260108') },
        { number: 3, title: 'Third', airDate: null },
      ],
      sources([
        [
          1,
          [
            { number: 1, title: 'Серія 1', airDate: day('20260103') },
            { number: 2, title: 'Серія 2', airDate: day('20260111') },
            { number: 3, title: 'Серія 3', airDate: day('20260115') },
          ],
        ],
      ]),
    );

    expect(pairedNumbers(pairs)).toEqual([
      [1, 1],
      [3, 3],
    ]);
  });

  it('pairs a renumbered season by unique English title only', () => {
    const pairs = pairTmdbEpisodes(
      3,
      [
        { number: 1, title: 'The Snowball Effect' },
        { number: 2, title: 'Chimps Ahoy!' },
        { number: 3, title: 'Episode 3' },
        { number: 4, title: 'Gone' },
        { number: 5, title: 'Lost in Translation' },
      ],
      sources(
        [[3, placeholders(6)]],
        [
          [
            3,
            [
              { number: 1, title: 'Chimps Ahoy' },
              { number: 2, title: 'Snowball Effect (Part 1)' },
              { number: 3, title: 'Episode 3' },
              { number: 4, title: 'Gone' },
              { number: 5, title: 'Gone' },
              { number: 6, title: 'Other' },
            ],
          ],
        ],
      ),
    );

    expect(pairedNumbers(pairs)).toEqual([
      [1, 2],
      [2, 1],
    ]);
  });

  it('pairs nothing in a renumbered season without English titles', () => {
    const pairs = pairTmdbEpisodes(
      5,
      [
        { number: 1, title: 'Rise and Shine' },
        { number: 2, title: 'Waiting' },
      ],
      sources([[5, placeholders(1)]]),
    );

    expect(pairs.size).toBe(0);
  });
});

describe('pairTmdbEpisodes with drifting air dates', () => {
  const beaversTvMaze: PairableEpisode[] = [
    { number: 1, title: 'Born to Be Beavers', airDate: day('19970419') },
    { number: 2, title: 'A Dam Too Far', airDate: day('19970426') },
    { number: 3, title: 'Go Beavers', airDate: day('19970913') },
  ];
  const beaversTmdb = sources(
    [
      [
        1,
        [
          { number: 1, title: 'Народжені бобрами', airDate: day('19970419'), stillPath: '/1.jpg' },
          {
            number: 2,
            title: 'Гребля надто далеко',
            airDate: day('19970503'),
            stillPath: '/2.jpg',
          },
          { number: 3, title: 'Вперед, бобри!', airDate: day('19970511'), stillPath: '/3.jpg' },
        ],
      ],
    ],
    [
      [
        1,
        [
          { number: 1, title: 'Born to Be Beavers' },
          { number: 2, title: 'A Dam Too Far' },
          { number: 3, title: 'Go Beavers!' },
        ],
      ],
    ],
  );

  it('pairs number twins whose dates drift once their English titles agree', () => {
    const pairs = pairTmdbEpisodes(1, beaversTvMaze, beaversTmdb);

    expect([...pairs].map(([ours, tmdb]) => [ours, tmdb.stillPath])).toEqual([
      [1, '/1.jpg'],
      [2, '/2.jpg'],
      [3, '/3.jpg'],
    ]);
  });

  it('keeps a number twin apart when its dates conflict and titles disagree', () => {
    const pairs = pairTmdbEpisodes(
      1,
      [...beaversTvMaze.slice(0, 2), { number: 3, title: 'Lodge Fever', airDate: day('19970913') }],
      beaversTmdb,
    );

    expect(pairedNumbers(pairs)).toEqual([
      [1, 1],
      [2, 2],
    ]);
  });

  it('pairs a drifting episode to another number when its title lives there', () => {
    const pairs = pairTmdbEpisodes(
      1,
      [
        { number: 1, title: 'Born to Be Beavers', airDate: day('19970419') },
        { number: 2, title: 'Go Beavers', airDate: day('19970913') },
        { number: 3, title: 'A Dam Too Far', airDate: day('19971001') },
      ],
      beaversTmdb,
    );

    expect(pairedNumbers(pairs)).toEqual([
      [1, 1],
      [2, 3],
      [3, 2],
    ]);
  });
});

describe('pairTmdbEpisodes with segment episodes', () => {
  const arnoldTmdb = sources(
    [
      [
        1,
        [
          {
            number: 1,
            title: 'Центр як фрукти',
            overview: 'Арнольд сниться, що місто стало фруктами.',
            runtime: 11,
            stillPath: '/fruits.jpg',
            rating: 7.1,
          },
          {
            number: 2,
            title: 'Велосипед Юджина',
            overview: 'Юджин отримує новий велосипед.',
            runtime: 11,
            stillPath: '/bike.jpg',
          },
          { number: 3, title: 'Різдво Арнольда', stillPath: '/xmas.jpg' },
          { number: 4, title: 'Heat', stillPath: '/heat.jpg' },
          { number: 5, title: 'Сніг', stillPath: '/snow.jpg' },
        ],
      ],
    ],
    [
      [
        1,
        [
          { number: 1, title: 'Downtown as Fruits' },
          { number: 2, title: "Eugene's Bike" },
          { number: 3, title: "Arnold's Christmas" },
          { number: 4, title: 'Heat' },
          { number: 5, title: 'Snow' },
        ],
      ],
    ],
  );

  it('pairs a TVMaze segment pair with its first TMDB segment and joins their texts', () => {
    const pairs = pairTmdbEpisodes(
      1,
      [
        { number: 1, title: "Downtown as Fruits / Eugene's Bike" },
        { number: 2, title: "Arnold's Christmas" },
      ],
      arnoldTmdb,
    );

    expect(pairs.get(1)).toEqual({
      number: 1,
      title: 'Центр як фрукти / Велосипед Юджина',
      overview: 'Арнольд сниться, що місто стало фруктами.\n\nЮджин отримує новий велосипед.',
      runtime: 22,
      stillPath: '/fruits.jpg',
      rating: 7.1,
    });
    expect(pairs.get(2)?.number).toBe(3);
  });

  it('leaves the title to TVMaze when a segment has no Ukrainian title', () => {
    const pairs = pairTmdbEpisodes(1, [{ number: 6, title: 'Heat / Snow' }], arnoldTmdb);

    expect(pairs.get(6)).toMatchObject({ number: 4, title: '', stillPath: '/heat.jpg' });
  });

  it('pairs nothing when one segment is unknown to TMDB', () => {
    const pairs = pairTmdbEpisodes(1, [{ number: 1, title: 'Heat / Stoop Kid' }], arnoldTmdb);

    expect(pairs.size).toBe(0);
  });

  it('splits titles only on a spaced slash between named segments', () => {
    expect(segmentTitles("Downtown as Fruits / Eugene's Bike")).toEqual([
      'Downtown as Fruits',
      "Eugene's Bike",
    ]);
    expect(segmentTitles('24/7')).toEqual([]);
    expect(segmentTitles('Heat / ')).toEqual([]);
    expect(segmentTitles(null)).toEqual([]);
  });
});

describe('seasonsNeedingEnglishTitles', () => {
  it('flags renumbered, drifting and segment seasons only', () => {
    const localized = new Map([
      [1, placeholders(2)],
      [2, [{ number: 1, title: 'Серія', airDate: day('20260110') }]],
      [3, placeholders(1)],
      [4, [{ number: 1, title: 'Серія', airDate: day('20260101') }]],
    ]);

    expect(
      seasonsNeedingEnglishTitles(
        new Map<number, PairableEpisode[]>([
          [1, [{ number: 1, title: 'Pilot' }]],
          [2, [{ number: 1, title: 'Pilot', airDate: day('20260101') }]],
          [3, [{ number: 1, title: 'Heat / Snow' }]],
          [4, [{ number: 1, title: 'Pilot', airDate: day('20260102') }]],
          [5, [{ number: 1, title: 'Pilot' }]],
        ]),
        localized,
      ),
    ).toEqual([1, 2, 3]);
  });
});

describe('pairTmdbEpisodes properties', () => {
  const TITLE_POOL = [
    'alpha',
    'beta',
    'gamma',
    'delta',
    'alpha / beta',
    'gamma / delta',
    'Episode 4',
  ];
  const dayArb = fc
    .integer({ min: 0, max: 30 })
    .map((offset) => addUtcDays(day('20260101'), offset));
  const episodesArb = fc
    .array(fc.record({ title: fc.constantFrom(...TITLE_POOL), airDate: fc.option(dayArb) }), {
      maxLength: 8,
    })
    .map((rows) => rows.map((row, index) => ({ number: index + 1, ...row })));
  const titleKeyOf = (title: string | null | undefined): string =>
    (title ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const conflict = (a?: Date | null, b?: Date | null): boolean =>
    !!a && !!b && Math.abs(a.getTime() - b.getTime()) > MAX_PAIRED_AIR_DATE_GAP_DAYS * MS_PER_DAY;

  it('never pairs one TMDB episode twice and never pairs a conflicting twin without its title', () => {
    fc.assert(
      fc.property(episodesArb, episodesArb, (ours, tmdbEnglish) => {
        const localized: NormalizedEpisode[] = tmdbEnglish.map(({ number, airDate }) => ({
          number,
          title: `Серія ${number}`,
          airDate,
        }));
        const pairs = pairTmdbEpisodes(1, ours, sources([[1, localized]], [[1, tmdbEnglish]]));

        const used = [...pairs].flatMap(([number, twin]) =>
          localized.includes(twin)
            ? [twin.number]
            : segmentTitles(ours.find((episode) => episode.number === number)?.title).map(
                (segment) => tmdbEnglish.find(({ title }) => title === segment)?.number,
              ),
        );
        expect(new Set(used).size).toBe(used.length);

        const conflictingWithoutTitle = ours.filter((episode) => {
          const twin = pairs.get(episode.number);
          if (twin?.number !== episode.number || !conflict(episode.airDate, twin.airDate)) {
            return false;
          }
          const english = titleKeyOf(
            tmdbEnglish.find(({ number }) => number === twin.number)?.title,
          );
          return (
            titleKeyOf(episode.title) !== english &&
            titleKeyOf(segmentTitles(episode.title)[0]) !== english
          );
        });
        expect(conflictingWithoutTitle).toEqual([]);
      }),
    );
  });

  it('pairs every episode with the same-titled TMDB episode whatever the air dates', () => {
    const titlesArb = fc.uniqueArray(fc.stringMatching(/^[a-z]{3,10}$/), {
      minLength: 1,
      maxLength: 15,
    });
    fc.assert(
      fc.property(
        titlesArb,
        fc.array(dayArb, { minLength: 15, maxLength: 15 }),
        fc.array(dayArb, { minLength: 15, maxLength: 15 }),
        (titles, ourDays, tmdbDays) => {
          const ours = titles.map((title, index) => ({
            number: index + 1,
            title,
            airDate: ourDays[index],
          }));
          const english = titles.map((title, index) => ({ number: index + 1, title }));
          const localized = titles.map((_, index) => ({
            number: index + 1,
            title: `Серія ${index + 1}`,
            airDate: tmdbDays[index],
          }));

          const pairs = pairTmdbEpisodes(1, ours, sources([[1, localized]], [[1, english]]));

          expect(pairedNumbers(pairs).sort((a, b) => a[0] - b[0])).toEqual(
            ours.map(({ number }) => [number, number]),
          );
        },
      ),
    );
  });

  it('pairs each merged segment episode with its first TMDB segment', () => {
    const groupsArb = fc
      .uniqueArray(fc.stringMatching(/^[a-z]{3,10}$/), { minLength: 1, maxLength: 20 })
      .chain((titles) =>
        fc
          .array(fc.boolean(), { minLength: titles.length, maxLength: titles.length })
          .map((merges) => {
            const groups: string[][] = [];
            titles.forEach((title, index) => {
              const last = groups[groups.length - 1];
              if (merges[index] && groups.length > 0 && last.length === 1) last.push(title);
              else groups.push([title]);
            });
            return { titles, groups };
          }),
      );
    fc.assert(
      fc.property(groupsArb, ({ titles, groups }) => {
        const english = titles.map((title, index) => ({ number: index + 1, title }));
        const ours = groups.map((group, index) => ({
          number: index + 1,
          title: group.join(' / '),
        }));

        const pairs = pairTmdbEpisodes(
          1,
          ours,
          sources([[1, placeholders(titles.length)]], [[1, english]]),
        );

        const expected = groups.map((group, index) => [index + 1, titles.indexOf(group[0]) + 1]);
        expect(pairedNumbers(pairs).sort((a, b) => a[0] - b[0])).toEqual(expected);
      }),
    );
  });
});
