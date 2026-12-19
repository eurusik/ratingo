import fc from 'fast-check';

import { MS_PER_DAY } from '@/common/constants';
import { utcDateFromDayId } from '@/common/utils/date.util';

import { PAIR_MIN_CONFIDENCE, PairMethod } from './constants/episode-alignment.constants';
import { alignEpisodes } from './episode-alignment';
import { type AlignableEpisode, type AlignableTmdbEpisode } from './models/episode-alignment.model';

type Ours = AlignableEpisode & { id: string };

const day = (iso: string): Date => utcDateFromDayId(iso.replace(/-/g, ''));

function at(ms: number): Date {
  const date = day('1970-01-01');
  date.setTime(ms);
  return date;
}

function ours(
  season: number,
  number: number,
  title: string | null,
  airDate: string | null,
  runtime: number | null = null,
): Ours {
  return {
    id: `${season}x${number}`,
    season,
    number,
    titles: [title],
    airDate: airDate ? day(airDate) : null,
    runtime,
  };
}

function tmdb(
  season: number,
  number: number,
  english: string | null,
  airDate: string | null,
  runtime: number | null = null,
  localized: string | null = `Серія ${number}`,
): AlignableTmdbEpisode {
  return {
    tmdbEpisodeId: season * 1000 + number,
    season,
    number,
    titles: [english, localized],
    airDate: airDate ? day(airDate) : null,
    runtime,
  };
}

function pairsOf(
  oursEpisodes: Ours[],
  tmdbEpisodes: AlignableTmdbEpisode[],
): Map<string, number[]> {
  const { pairs } = alignEpisodes(oursEpisodes, tmdbEpisodes);
  const byOurs = new Map<string, number[]>();
  for (const pair of pairs) {
    for (const episode of pair.ours) {
      byOurs.set(
        episode.id,
        pair.tmdb.map(({ tmdbEpisodeId }) => tmdbEpisodeId),
      );
    }
  }
  return byOurs;
}

describe('alignEpisodes', () => {
  it('pairs drifting air dates by title (Злюки бобри, TMDB 3579)', () => {
    const result = pairsOf(
      [
        ours(1, 1, 'Born to Be Beavers', '1997-04-19', 15),
        ours(1, 2, 'Up All Night', '1997-04-19', 15),
        ours(1, 3, 'A Dam Too Far', '1997-04-20', 15),
        ours(1, 4, 'Long in the Teeth', '1997-04-20', 15),
        ours(1, 5, 'Gift Hoarse', '1997-04-27', 15),
        ours(1, 6, 'Go Beavers', '1997-04-27', 15),
      ],
      [
        tmdb(1, 1, 'Born to Be Beavers', '1997-04-19', 10),
        tmdb(1, 2, 'Up All Night', '1997-04-19', 10),
        tmdb(1, 3, 'A Dam Too Far', '1997-04-27', 10),
        tmdb(1, 4, 'Long in the Teeth', '1997-04-27', 10),
        tmdb(1, 5, 'Gift Hoarse', '1997-05-04', 10),
        tmdb(1, 6, 'Go Beavers!', '1997-05-04', 10),
      ],
    );

    expect([...result]).toEqual([
      ['1x1', [1001]],
      ['1x2', [1002]],
      ['1x3', [1003]],
      ['1x4', [1004]],
      ['1x5', [1005]],
      ['1x6', [1006]],
    ]);
  });

  it('trusts an exact title over an air date moved by months', () => {
    const result = pairsOf(
      [
        ours(4, 1, 'Chocolate Up to Experience', '2000-09-02'),
        ours(4, 2, 'Three Dag Nite!', '2000-09-02'),
      ],
      [
        tmdb(4, 1, 'Chocolate Up to Experience', '2000-11-01'),
        tmdb(4, 2, 'Three Dag Nite!', '2000-11-01'),
      ],
    );

    expect(result.get('4x1')).toEqual([4001]);
    expect(result.get('4x2')).toEqual([4002]);
  });

  it('pairs a merged TVMaze episode with both TMDB segments (Гей, Арнольде!, TMDB 537)', () => {
    const { pairs, unpairedTmdb } = alignEpisodes(
      [
        ours(1, 1, "Downtown as Fruits / Eugene's Bike", '1996-10-07', 30),
        ours(1, 2, 'The Little Pink Book / Field Trip', '1996-10-09', 30),
        ours(1, 3, "Arnold's Christmas", '1996-12-14', 30),
      ],
      [
        tmdb(1, 1, 'Downtown as Fruits', '1996-10-07', 12),
        tmdb(1, 2, "Eugene's Bike", '1996-10-07', 12),
        tmdb(1, 3, 'The Little Pink Book', '1996-10-09', 12),
        tmdb(1, 4, 'Field Trip', '1996-10-09', 12),
        tmdb(1, 5, "Arnold's Christmas", '1996-12-14', 25),
      ],
    );

    expect(pairs.map(({ tmdb: twins, method }) => [twins.map((t) => t.number), method])).toEqual([
      [[1, 2], PairMethod.SEGMENTS],
      [[3, 4], PairMethod.SEGMENTS],
      [[5], PairMethod.DATE_TITLE],
    ]);
    expect(unpairedTmdb).toEqual([]);
  });

  it('pairs TMDB two-parters with both TVMaze parts', () => {
    const result = pairsOf(
      [
        ours(1, 1, 'Pilot', '2010-01-01', 45),
        ours(1, 2, 'The Storm (1)', '2010-01-08', 45),
        ours(1, 3, 'The Storm (2)', '2010-01-08', 45),
        ours(1, 4, 'Aftermath', '2010-01-15', 45),
      ],
      [
        tmdb(1, 1, 'Pilot', '2010-01-01', 44),
        tmdb(1, 2, 'The Storm', '2010-01-08', 88),
        tmdb(1, 3, 'Aftermath', '2010-01-15', 44),
      ],
    );

    expect(result.get('1x2')).toEqual([1002]);
    expect(result.get('1x3')).toEqual([1002]);
    expect(result.get('1x4')).toEqual([1003]);
  });

  it('aligns across different season splits (Ushio to Tora, TMDB 63085)', () => {
    const oursEpisodes = [
      ...[1, 2, 3].map((n) =>
        ours(1, n, `Ushio part ${String.fromCharCode(96 + n)}`, `2015-07-0${n}`),
      ),
      ...[1, 2].map((n) => ours(2, n, null, `2016-04-0${n}`)),
    ];
    const tmdbEpisodes = [
      ...[1, 2, 3].map((n) => tmdb(1, n, null, `2015-07-0${n}`)),
      ...[4, 5].map((n) => tmdb(1, n, null, `2016-04-0${n - 3}`)),
    ];

    const result = pairsOf(oursEpisodes, tmdbEpisodes);

    expect(result.get('2x1')).toEqual([1004]);
    expect(result.get('2x2')).toEqual([1005]);
  });

  it('pairs 13/12/13/12 TVMaze seasons with one TMDB season of 50 (Кров+, TMDB 19849)', () => {
    const sizes = [13, 12, 13, 12];
    const start = day('2005-10-08').getTime();
    const weekly = (index: number): string =>
      at(start + index * 7 * MS_PER_DAY)
        .toISOString()
        .slice(0, 10);
    let index = 0;
    const oursEpisodes = sizes.flatMap((size, season) =>
      Array.from({ length: size }, (_, n) => ours(season + 1, n + 1, null, weekly(index++))),
    );
    const tmdbEpisodes = Array.from({ length: 50 }, (_, n) => tmdb(1, n + 1, null, weekly(n)));

    const result = pairsOf(oursEpisodes, tmdbEpisodes);

    expect(result.size).toBe(50);
    expect(result.get('4x12')).toEqual([1050]);
    expect(result.get('2x1')).toEqual([1014]);
  });

  it('pairs numbered placeholders by date (Tropicaliente 41815, Закрытая школа 46104)', () => {
    const result = pairsOf(
      [
        ours(1, 1, 'Episódio 1', '1994-05-16', 45),
        ours(1, 2, 'Серия 02', '1994-05-17', 45),
        ours(1, 3, 'Episódio 3', '1994-05-18', 45),
      ],
      [
        tmdb(1, 1, 'Chapter 1', '1994-05-16', 50),
        tmdb(1, 2, 'Episode 2', '1994-05-17', 46),
        tmdb(1, 3, 'Chapter 3', '1994-05-18', 44),
      ],
    );

    expect([...result.values()]).toEqual([[1001], [1002], [1003]]);
  });

  it('keeps apart episodes whose English titles disagree on a year-only date (Bolek i Lolek)', () => {
    const result = pairsOf(
      [ours(6, 1, 'Uncle Carl', '1980-01-01', 10)],
      [tmdb(6, 63, 'Baptism on the Equator', '1980-01-01', 10)],
    );

    expect(result.size).toBe(0);
  });

  it('gives January 1 no date evidence, since TVMaze dates year-only episodes that way', () => {
    const placeholder = {
      ...ours(6, 1, 'Uncle Carl', null),
      airDate: at(day('1980-01-01').getTime() + 11 * 3600 * 1000),
    };

    expect(pairsOf([placeholder], [tmdb(6, 63, 'Baptism on the Equator', '1980-01-01')]).size).toBe(
      0,
    );
  });

  it('pairs an adjacent swap in TMDB order by title', () => {
    const result = pairsOf(
      [
        ours(3, 35, 'Come Shell or High Water', '1999-11-20'),
        ours(3, 36, 'Dagski & Norb', '1999-11-20'),
      ],
      [
        tmdb(3, 35, 'Dagski and Norb', '2000-10-14'),
        tmdb(3, 36, 'Shell or High Water', '2000-10-14'),
      ],
    );

    expect(result.get('3x35')).toEqual([3036]);
    expect(result.get('3x36')).toEqual([3035]);
  });

  it('pairs undated placeholder episodes only between confident pairs', () => {
    const { pairs } = alignEpisodes(
      [
        ours(2, 1, 'Вибір наосліп 1', '2012-01-08'),
        ours(2, 2, 'Вибір наосліп 2', '2012-01-15'),
        ours(2, 3, 'Вибір наосліп 3', '2012-01-22'),
        ours(2, 4, 'Фінал', '2012-01-29'),
        ours(2, 5, 'Після фіналу', '2012-02-05'),
      ],
      [
        tmdb(2, 1, 'Episode 1', '2012-01-08'),
        tmdb(2, 2, 'Episode 2', null),
        tmdb(2, 3, 'Episode 3', null),
        tmdb(2, 4, 'Episode 4', '2012-01-29'),
        tmdb(2, 5, 'Episode 5', null),
        tmdb(2, 6, 'Episode 6', null),
      ],
    );

    expect(pairs.map(({ ours: [episode], method }) => [episode.id, method])).toEqual([
      ['2x1', PairMethod.DATE],
      ['2x2', PairMethod.ORDER],
      ['2x3', PairMethod.ORDER],
      ['2x4', PairMethod.DATE],
    ]);
  });

  it('pairs a long daily show whose TVMaze seasons are years (The Young and the Restless, TMDB 1054)', () => {
    const start = day('2012-01-02').getTime();
    const dated = (index: number): string =>
      at(start + (index + Math.floor(index / 5) * 2) * MS_PER_DAY)
        .toISOString()
        .slice(0, 10);
    const count = 1100;
    const oursEpisodes = Array.from({ length: count }, (_, index) =>
      ours(2012 + Math.floor(index / 260), (index % 260) + 1, `Episode ${index + 1}`, dated(index)),
    );
    const tmdbEpisodes = Array.from({ length: count }, (_, index) =>
      tmdb(40, index + 1, null, dated(index)),
    );

    const result = pairsOf(oursEpisodes, tmdbEpisodes);

    expect(result.size).toBe(count);
    expect(result.get('2015x1')).toEqual([40000 + 781]);
  });

  describe('seasons of the same shape', () => {
    const weekly = (index: number, from: string, everyDays: number): string =>
      at(day(from).getTime() + index * everyDays * MS_PER_DAY)
        .toISOString()
        .slice(0, 10);
    const fourADay = (index: number): string =>
      at(day('2022-10-24').getTime() + (Math.floor(index / 4) * 7 + (index % 4)) * MS_PER_DAY)
        .toISOString()
        .slice(0, 10);

    it('pairs by number when TMDB dates one of four weekly episodes (Полкан, TMDB 212772)', () => {
      const result = pairsOf(
        Array.from({ length: 16 }, (_, index) =>
          ours(1, index + 1, `Серия ${index + 1}`, fourADay(index), 30),
        ),
        Array.from({ length: 16 }, (_, index) =>
          tmdb(1, index + 1, `Episode ${index + 1}`, weekly(index, '2022-10-24', 7), null),
        ),
      );

      expect(result.size).toBe(16);
      for (let number = 1; number <= 16; number++) {
        expect(result.get(`1x${number}`)).toEqual([1000 + number]);
      }
    });

    it('pairs a season TVMaze lists on one day while TMDB airs it weekly (Mint, TMDB 247032)', () => {
      const result = pairsOf(
        Array.from({ length: 8 }, (_, index) =>
          ours(1, index + 1, `Episode ${index + 1}`, '2026-04-20', 28),
        ),
        Array.from({ length: 8 }, (_, index) =>
          tmdb(
            1,
            index + 1,
            `Episode ${index + 1}`,
            weekly(Math.floor(index / 2), '2026-04-20', 7),
            28,
          ),
        ),
      );

      expect([...result.values()]).toEqual(Array.from({ length: 8 }, (_, index) => [1001 + index]));
    });

    it('pairs a season whose only dates are year-only (Kylmä kausi, TMDB 309745)', () => {
      const result = pairsOf(
        [ours(1, 1, 'Haastaja', '2026-01-01', 50), ours(1, 2, 'Nauti siitä', '2026-01-01', 50)],
        [tmdb(1, 1, 'Episode 1', '2026-01-01', 50), tmdb(1, 2, 'Episode 2', '2026-01-01', 50)],
      );

      expect(result.get('1x1')).toEqual([1001]);
      expect(result.get('1x2')).toEqual([1002]);
    });

    it('pairs by number an episode TMDB dates years off (Спрут, TMDB 12822)', () => {
      const result = pairsOf(
        [
          ours(1, 1, 'Primera Puntata', '1984-03-11', 65),
          ours(1, 2, 'Seconda Puntata', '1984-03-12', 65),
          ours(1, 3, 'Terza Puntata', '1984-03-18', 65),
        ],
        [
          tmdb(1, 1, 'Episode 1', '1984-03-11', 62),
          tmdb(1, 2, 'Episode 2', '1989-03-06', 58),
          tmdb(1, 3, 'Episode 3', '1984-03-19', 62),
        ],
      );

      expect(result.get('1x2')).toEqual([1002]);
      expect(result.get('1x3')).toEqual([1003]);
    });

    it('keeps a season apart when its dates match another TMDB season (Світ навиворіт, TMDB 69360)', () => {
      const { pairs } = alignEpisodes(
        [
          ours(14, 1, 'Скарби Дніпра', '2023-12-01', 50),
          ours(14, 2, 'Ціна хліба', '2023-12-08', 50),
        ],
        [
          tmdb(14, 1, 'Episode 1', '2021-10-30', 45),
          tmdb(14, 2, 'Episode 2', '2021-11-06', 45),
          tmdb(15, 1, 'Episode 1', '2023-12-01', 50),
          tmdb(15, 2, 'Episode 2', '2023-12-08', 50),
        ],
      );

      expect(pairs.map(({ ours: [o], tmdb: [t] }) => [o.id, t.tmdbEpisodeId])).toEqual([
        ['14x1', 15001],
        ['14x2', 15002],
      ]);
    });

    it('keeps title pairs when TMDB orders a season differently', () => {
      const result = pairsOf(
        [
          ours(1, 1, 'Скарби Дніпра та його острови', '2023-09-17', 50),
          ours(1, 2, 'Справжня ціна хліба', '2023-09-24', 50),
        ],
        [
          tmdb(1, 1, null, '2021-10-30', 45, 'Справжня ціна хлібу'),
          tmdb(1, 2, null, '2021-11-06', 45, 'Скарби Дніпра і його острови'),
        ],
      );

      expect(result.get('1x1')).toEqual([1002]);
      expect(result.get('1x2')).toEqual([1001]);
    });

    it('does not pair by number when titles disagree (Мушачий час, TMDB 285636)', () => {
      const result = pairsOf(
        [
          ours(1, 1, 'Hoy empiezo de nuevo', '2026-01-01', 32),
          ours(1, 2, 'Pena por envenenamientos', '2026-01-01', 34),
        ],
        [
          tmdb(1, 1, "Today, I'm starting over", '2026-01-01', 32),
          tmdb(1, 2, 'The Price of Poison', '2026-01-01', 34),
        ],
      );

      expect(result.size).toBe(0);
    });
  });

  it('leaves TMDB episodes not listed by TVMaze unpaired', () => {
    const { unpairedTmdb } = alignEpisodes(
      [ours(1, 1, 'Opening', '2020-03-01')],
      [tmdb(1, 1, 'Opening', '2020-03-01'), tmdb(1, 2, 'Closing', '2020-03-08')],
    );

    expect(unpairedTmdb.map(({ number }) => number)).toEqual([2]);
  });
});

const LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');
const titleArb = fc
  .array(fc.constantFrom(...LETTERS), { minLength: 10, maxLength: 16 })
  .map((letters) => letters.join(''));
const showArb = fc
  .record({
    titles: fc.uniqueArray(titleArb, { minLength: 1, maxLength: 40 }),
    gaps: fc.array(fc.integer({ min: 3, max: 14 }), { minLength: 40, maxLength: 40 }),
    seasonSize: fc.integer({ min: 1, max: 15 }),
  })
  .map(({ titles, gaps, seasonSize }) => {
    let time = day('2001-03-05').getTime();
    return titles.map((title, index) => {
      time += gaps[index] * MS_PER_DAY;
      return {
        title,
        airDate: at(time),
        season: Math.floor(index / seasonSize) + 1,
        number: (index % seasonSize) + 1,
      };
    });
  });

type Generated = { title: string; airDate: Date; season: number; number: number };

function asOurs(episodes: readonly Generated[]): Ours[] {
  return episodes.map(({ title, airDate, season, number }) => ({
    id: `${season}x${number}`,
    season,
    number,
    titles: [title],
    airDate,
    runtime: 30,
  }));
}

function asTmdb(episodes: readonly Generated[], seasonSize: number): AlignableTmdbEpisode[] {
  return episodes.map(({ title, airDate }, index) => ({
    tmdbEpisodeId: index,
    season: Math.floor(index / seasonSize) + 1,
    number: (index % seasonSize) + 1,
    titles: [title, null],
    airDate,
    runtime: 30,
  }));
}

describe('alignEpisodes properties', () => {
  it('pairs every episode with its own twin whatever the TMDB season split', () => {
    fc.assert(
      fc.property(showArb, fc.integer({ min: 1, max: 50 }), (show, tmdbSeasonSize) => {
        const result = pairsOf(asOurs(show), asTmdb(show, tmdbSeasonSize));
        return asOurs(show).every(({ id }, index) => result.get(id)?.[0] === index);
      }),
    );
  });

  it('keeps every remaining twin when TMDB drops episodes', () => {
    fc.assert(
      fc.property(
        showArb,
        fc.array(fc.boolean(), { minLength: 40, maxLength: 40 }),
        (show, kept) => {
          const tmdbEpisodes = asTmdb(show, 100).filter((_, index) => kept[index]);
          const result = pairsOf(asOurs(show), tmdbEpisodes);
          return asOurs(show).every(({ id }, index) =>
            kept[index] ? result.get(id)?.[0] === index : !result.has(id),
          );
        },
      ),
    );
  });

  it('ignores air date jitter within a day', () => {
    fc.assert(
      fc.property(
        showArb,
        fc.array(fc.integer({ min: -20, max: 20 }), { minLength: 40, maxLength: 40 }),
        (show, jitterHours) => {
          const tmdbEpisodes = asTmdb(show, 100).map((episode, index) => ({
            ...episode,
            titles: [null, null],
            airDate: at(episode.airDate!.getTime() + (jitterHours[index] * MS_PER_DAY) / 24),
          }));
          const result = pairsOf(asOurs(show), tmdbEpisodes);
          return asOurs(show).every(({ id }, index) => result.get(id)?.[0] === index);
        },
      ),
    );
  });

  it('uses each episode at most once and writes only confident pairs', () => {
    fc.assert(
      fc.property(showArb, showArb, (oursShow, tmdbShow) => {
        const { pairs } = alignEpisodes(asOurs(oursShow), asTmdb(tmdbShow, 10));
        const oursIds = pairs.flatMap((pair) => pair.ours.map(({ id }) => id));
        const tmdbIds = pairs.flatMap((pair) =>
          pair.tmdb.map(({ tmdbEpisodeId }) => tmdbEpisodeId),
        );
        return (
          new Set(oursIds).size === oursIds.length &&
          new Set(tmdbIds).size === tmdbIds.length &&
          pairs.every(({ confidence }) => confidence >= PAIR_MIN_CONFIDENCE)
        );
      }),
    );
  });
});
