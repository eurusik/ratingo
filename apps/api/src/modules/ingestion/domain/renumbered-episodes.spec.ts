import { MS_PER_DAY, MS_PER_HOUR } from '@/common/constants';
import { addUtcDays, middayUtcOfCalendarDate } from '@/common/utils/date.util';

import { PairMethod } from './constants/episode-alignment.constants';
import { SeasonLayout } from './constants/season-layout.constants';
import { alignEpisodes } from './episode-alignment';
import { type AlignableTmdbEpisode } from './models/episode-alignment.model';
import { type RenumberedEpisode } from './models/normalized-media.model';
import {
  type PlacedEpisode,
  type SeasonLayoutFacts,
  type SeasonPlan,
} from './models/season-layout.model';
import { renumberedEpisodes } from './renumbered-episodes';
import {
  layoutFactsOf,
  numberedAirings,
  placedEpisodes,
  type SeasonSize,
  type SplitShow,
} from './season-layout.testing';

const PREMIERE = middayUtcOfCalendarDate('2015-01-05');
const NOW = middayUtcOfCalendarDate('2026-12-29');

const TV_MAZE: SeasonSize[] = [
  { season: 1, episodes: 4 },
  { season: 2, episodes: 3, firstEpisode: 25 },
  { season: 3, episodes: 3, firstEpisode: 28 },
];
const TMDB: SeasonSize[] = [
  { season: 1, episodes: 4 },
  { season: 2, episodes: 20, firstEpisode: 5 },
  { season: 3, episodes: 3, firstEpisode: 25 },
  { season: 4, episodes: 3, firstEpisode: 28 },
];
const SHOW: SplitShow = { tvMaze: TV_MAZE, tmdb: TMDB, contested: [2] };

const TMDB_PLAN: SeasonPlan = {
  layout: SeasonLayout.TMDB,
  tvMazeSeasons: [],
  tmdbSeasons: [1, 2, 3, 4],
  seasonsStartingAlike: [],
};
const TV_MAZE_PLAN: SeasonPlan = {
  layout: SeasonLayout.TVMAZE,
  tvMazeSeasons: [1, 2, 3],
  tmdbSeasons: [],
  seasonsStartingAlike: [1],
};

function placed(seasons: readonly SeasonSize[]): PlacedEpisode[] {
  return placedEpisodes(numberedAirings(seasons), PREMIERE);
}

function movesOf(
  plan: SeasonPlan,
  stored: readonly PlacedEpisode[],
  show: SplitShow = SHOW,
): string[] {
  return renumberedEpisodes(plan, layoutFactsOf({ ...show, stored }, PREMIERE, NOW)).map(
    ({ from, to }) => `${from.seasonNumber}x${from.number} > ${to.seasonNumber}x${to.number}`,
  );
}

const SHIFTED_BY_ONE_SEASON = [
  '2x1 > 3x1',
  '2x2 > 3x2',
  '2x3 > 3x3',
  '3x1 > 4x1',
  '3x2 > 4x2',
  '3x3 > 4x3',
];

describe('renumberedEpisodes', () => {
  it('follows seasons that shift by one', () => {
    expect(movesOf(TMDB_PLAN, placed(TV_MAZE))).toEqual(SHIFTED_BY_ONE_SEASON);
  });

  it('moves nothing when the plan keeps the stored numbers', () => {
    expect(movesOf(TV_MAZE_PLAN, placed(TV_MAZE))).toEqual([]);
    expect(movesOf(TMDB_PLAN, placed(TMDB))).toEqual([]);
  });

  it('remembers when the stored episode aired', () => {
    const stored = placed(TV_MAZE).slice(4, 5);

    expect(
      renumberedEpisodes(TMDB_PLAN, layoutFactsOf({ ...SHOW, stored }, PREMIERE, NOW)),
    ).toEqual([
      {
        from: { seasonNumber: 2, number: 1 },
        to: { seasonNumber: 3, number: 1 },
        airDate: stored[0].airDate,
      },
    ]);
  });

  it('leaves an episode that neither source has at that time under that number', () => {
    const unknown = placed(TV_MAZE).map((episode) => ({
      ...episode,
      airDate: episode.airDate && addUtcDays(episode.airDate, 3),
    }));

    expect(movesOf(TMDB_PLAN, unknown)).toEqual([]);
  });

  it('leaves an undated episode', () => {
    const undated = placed(TV_MAZE).map((episode) => ({ ...episode, airDate: null }));

    expect(movesOf(TMDB_PLAN, undated)).toEqual([]);
  });

  it('leaves an episode whose twin aired at another time', () => {
    const facts = layoutFactsOf({ ...SHOW, stored: placed(TV_MAZE) }, PREMIERE, NOW);
    const pairs = facts.pairs.map((pair) => ({
      ...pair,
      tmdb: pair.tmdb.map((episode) => ({
        ...episode,
        airDate: episode.airDate && addUtcDays(episode.airDate, 6),
      })),
    }));

    expect(renumberedEpisodes(TMDB_PLAN, { ...facts, pairs })).toEqual([]);
  });

  describe('one season that both sources number alike but date six days apart', () => {
    const season = [{ season: 1, episodes: 12 }];
    const datedLater = (isNamed: boolean): SeasonLayoutFacts => {
      const show = { tvMaze: season, tmdb: season, contested: [], stored: placed(season) };
      const { tvMaze, tmdb, ...facts } = layoutFactsOf(show, PREMIERE, NOW);
      const shifted = tmdb.map((episode, index) => ({
        ...episode,
        titles: isNamed ? (tvMaze.at(index + 1)?.titles ?? ['Finale']) : [],
        airDate: episode.airDate && addUtcDays(episode.airDate, 6),
      }));
      return {
        ...facts,
        tvMaze,
        tmdb: shifted,
        pairs: alignEpisodes(tvMaze, shifted).pairs,
      };
    };

    it('leaves the episodes when only the dates point at the previous number', () => {
      expect(renumberedEpisodes(TMDB_PLAN, datedLater(false))).toEqual([]);
    });

    it('moves the episodes when their names point there too', () => {
      const moves = renumberedEpisodes(TMDB_PLAN, datedLater(true));

      expect(moves.map(({ from, to }) => from.number - to.number)).toEqual(Array(11).fill(1));
    });
  });

  it('leaves an episode that the plan does not have', () => {
    const onlyInTvMaze = [...TV_MAZE, { season: 4, episodes: 2, firstEpisode: 90 }];

    expect(movesOf(TMDB_PLAN, placed(onlyInTvMaze), { ...SHOW, tvMaze: onlyInTvMaze })).toEqual(
      SHIFTED_BY_ONE_SEASON,
    );
  });

  describe('a stored season that the plan does not have, dated a week apart by the sources', () => {
    const years = [{ season: 2002, episodes: 6 }];
    const tmdb = [
      { season: 1, episodes: 4 },
      { season: 2, episodes: 2 },
    ];
    const plan: SeasonPlan = { ...TMDB_PLAN, tmdbSeasons: [1, 2] };
    const factsWith = (isNamed: boolean): SeasonLayoutFacts => {
      const show = { tvMaze: years, tmdb, contested: [2002], stored: placed(years) };
      const facts = layoutFactsOf(show, PREMIERE, NOW);
      const datedLater = facts.tmdb.map((episode) => ({
        ...episode,
        titles: isNamed ? episode.titles : [],
        airDate: episode.airDate && addUtcDays(episode.airDate, 5),
      }));
      return { ...facts, tmdb: datedLater, pairs: alignEpisodes(facts.tvMaze, datedLater).pairs };
    };
    const targetsOf = (facts: SeasonLayoutFacts): string[] =>
      renumberedEpisodes(plan, facts).map(({ to }) => `${to.seasonNumber}x${to.number}`);

    it('moves the episodes that have the same name', () => {
      expect(targetsOf(factsWith(true))).toEqual(['1x1', '1x2', '1x3', '1x4', '2x1', '2x2']);
    });

    it('leaves an episode that only its neighbours point to', () => {
      const facts = factsWith(true);
      const tmdbWithRenamed = facts.tmdb.map((episode, index) =>
        index === 2 ? { ...episode, titles: ['Qwertyuiop'] } : episode,
      );
      const { pairs } = alignEpisodes(facts.tvMaze, tmdbWithRenamed);

      expect(pairs[2].method).toBe(PairMethod.ORDER);
      expect(targetsOf({ ...facts, tmdb: tmdbWithRenamed, pairs })).toEqual([
        '1x1',
        '1x2',
        '1x4',
        '2x1',
        '2x2',
      ]);
    });

    it('leaves the episodes without a name', () => {
      expect(targetsOf(factsWith(false))).toEqual([]);
    });
  });

  describe('a stored season that the plan does not have, with one name for several episodes', () => {
    const years = [{ season: 2020, episodes: 3 }];
    const plan: SeasonPlan = { ...TMDB_PLAN, tmdbSeasons: [1] };
    const targetsWith = (
      titleOf: (ordinal: number) => string,
      { tmdbTitleOf = titleOf, firstInTmdb = 2, daysLater = 9 } = {},
    ): string[] => {
      const show = {
        tvMaze: years,
        tmdb: [{ season: 1, episodes: 4 - firstInTmdb, firstEpisode: firstInTmdb }],
        contested: [2020],
        stored: placed(years).slice(1, 2),
      };
      const facts = layoutFactsOf(show, PREMIERE, NOW);
      const tvMaze = facts.tvMaze.map((episode) => ({
        ...episode,
        titles: [titleOf(episode.number)],
      }));
      const tmdb = facts.tmdb.map((episode) => ({
        ...episode,
        titles: [tmdbTitleOf(episode.number + firstInTmdb - 1)],
        airDate: episode.airDate && addUtcDays(episode.airDate, daysLater),
      }));
      const { pairs } = alignEpisodes(tvMaze, tmdb);
      return renumberedEpisodes(plan, { ...facts, tvMaze, tmdb, pairs }).map(
        ({ from, to }) => `${from.number} > ${to.seasonNumber}x${to.number}`,
      );
    };

    it('moves an episode whose name no other episode has', () => {
      expect(targetsWith((ordinal) => ['Abcdefg', 'Hijklmn', 'Opqrstu'][ordinal - 1])).toEqual([
        '2 > 1x1',
      ]);
    });

    describe('that differ only by the part of the story', () => {
      const tvMazePart = (ordinal: number): string => `Shirleyverse, Part ${ordinal}`;
      const tmdbTitleOf = (ordinal: number): string => `Shirleyverse (${ordinal})`;

      it('moves the episode to the same part', () => {
        expect(targetsWith(tvMazePart, { tmdbTitleOf, firstInTmdb: 1, daysLater: 24 })).toEqual([
          '2 > 1x2',
        ]);
      });

      it('leaves the episode when its pair is another part', () => {
        expect(targetsWith(tvMazePart, { tmdbTitleOf })).toEqual([]);
      });
    });

    it('leaves an episode whose name others have too', () => {
      expect(targetsWith(() => 'Finale')).toEqual([]);
    });
  });

  describe('the last episode of a season that the plan does not have, named differently (Shippuden)', () => {
    const years = [{ season: 2017, episodes: 5 }];
    const tmdb = [{ season: 20, episodes: 5 }];
    const plan: SeasonPlan = { ...TMDB_PLAN, tmdbSeasons: [20] };
    const lastTargetWith = (
      last: Partial<AlignableTmdbEpisode>,
      more: AlignableTmdbEpisode[] = [],
    ): string | undefined => {
      const show = { tvMaze: years, tmdb, contested: [2017], stored: placed(years) };
      const facts = layoutFactsOf(show, PREMIERE, NOW);
      const renamed = [
        ...facts.tmdb.slice(0, -1),
        { ...facts.tmdb[4], titles: ['Qwertyuiop'], runtime: null, ...last },
        ...more,
      ];
      const { pairs } = alignEpisodes(facts.tvMaze, renamed);
      expect(pairs).toHaveLength(4);
      return renumberedEpisodes(plan, { ...facts, tmdb: renamed, pairs })
        .filter(({ from }) => from.number === 5)
        .map(({ to }) => `${to.seasonNumber}x${to.number}`)[0];
    };
    const lastAirDate = placed(years)[4].airDate as Date;
    const oneMore: AlignableTmdbEpisode = {
      tmdbEpisodeId: 1,
      season: 20,
      number: 6,
      titles: ['Zxcvbnm'],
      airDate: addUtcDays(lastAirDate, 40),
      runtime: null,
    };

    it('goes to the only TMDB episode left without a pair when both aired the same day', () => {
      expect(lastTargetWith({})).toBe('20x5');
    });

    it('stays when TMDB has one more episode without a pair, even on another day', () => {
      expect(lastTargetWith({}, [oneMore])).toBeUndefined();
    });

    it('stays when the remaining episode aired on another day', () => {
      expect(lastTargetWith({ airDate: addUtcDays(lastAirDate, 1) })).toBeUndefined();
    });
  });

  describe('a daily show', () => {
    const plan: SeasonPlan = { ...TMDB_PLAN, tmdbSeasons: [5] };
    const daily = <Episode extends { number: number; airDate?: Date | null }>(
      episodes: readonly Episode[],
    ): Episode[] =>
      episodes.map((episode) => ({
        ...episode,
        airDate: addUtcDays(PREMIERE, episode.number - 1),
      }));
    const targetsOf = (
      storedEpisodes: number,
      airDateOfStored: (airDate: Date) => Date = (airDate) => airDate,
    ): string[] => {
      const show = {
        tvMaze: [{ season: 2, episodes: 6 }],
        tmdb: [{ season: 5, episodes: 6 }],
        contested: [2],
        stored: placed([{ season: 2, episodes: storedEpisodes }]),
      };
      const facts = layoutFactsOf(show, PREMIERE, NOW);
      const tvMaze = daily(facts.tvMaze);
      const tmdb = daily(facts.tmdb);
      const stored = daily(facts.stored).map((episode) => ({
        ...episode,
        airDate: episode.airDate && airDateOfStored(episode.airDate),
      }));
      const { pairs } = alignEpisodes(tvMaze, tmdb);
      return renumberedEpisodes(plan, { ...facts, tvMaze, tmdb, stored, pairs }).map(
        ({ from, to }) => `${from.number} > ${to.seasonNumber}x${to.number}`,
      );
    };
    const EVERY_EPISODE = ['1 > 5x1', '2 > 5x2', '3 > 5x3', '4 > 5x4', '5 > 5x5', '6 > 5x6'];

    it('moves every episode while the numbers match the dates', () => {
      expect(targetsOf(6)).toEqual(EVERY_EPISODE);
    });

    it('leaves the episodes when a source inserted one before them since the last sync', () => {
      expect(targetsOf(5, (airDate) => addUtcDays(airDate, 1))).toEqual([]);
    });

    it('leaves an episode that aired as the first one of the next year', () => {
      const show = {
        tvMaze: [
          { season: 2020, episodes: 1 },
          { season: 2021, episodes: 1 },
        ],
        tmdb: [{ season: 5, episodes: 2 }],
        contested: [2020, 2021],
      };
      const facts = layoutFactsOf(show, PREMIERE, NOW);
      const inOrder = <Episode extends { airDate?: Date | null }>(
        episodes: readonly Episode[],
      ): Episode[] =>
        episodes.map((episode, index) => ({ ...episode, airDate: addUtcDays(PREMIERE, index) }));
      const tvMaze = inOrder(facts.tvMaze);
      const tmdb = inOrder(facts.tmdb);
      const { pairs } = alignEpisodes(tvMaze, tmdb);
      const storedOn = (airDate: Date): PlacedEpisode[] => [
        { seasonNumber: 2020, number: 1, airDate, watched: true },
      ];
      const movesFrom = (stored: PlacedEpisode[]): RenumberedEpisode[] =>
        renumberedEpisodes(plan, { ...facts, tvMaze, tmdb, stored, pairs });

      expect(movesFrom(storedOn(PREMIERE))).toHaveLength(1);
      expect(movesFrom(storedOn(addUtcDays(PREMIERE, 1)))).toEqual([]);
    });

    it('moves every episode when only the hours differ', () => {
      const hoursLater = (airDate: Date): Date =>
        addUtcDays(airDate, (20 * MS_PER_HOUR) / MS_PER_DAY);

      expect(targetsOf(6, hoursLater)).toEqual(EVERY_EPISODE);
    });
  });
});
