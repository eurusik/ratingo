import { ShowStatus } from '@/common/enums/show-status.enum';
import { middayUtcOfCalendarDate } from '@/common/utils/date.util';

import { SeasonLayout } from './constants/season-layout.constants';
import { type PlacedEpisode, type SeasonPlan } from './models/season-layout.model';
import { chooseSeasonPlan, needsComparison } from './season-layout';
import {
  airDateOf,
  layoutFactsOf,
  numberedAirings,
  placedEpisodes,
  type SeasonSize,
  type SplitShow,
} from './season-layout.testing';

const PREMIERE = middayUtcOfCalendarDate('2015-01-05');
const NOW = middayUtcOfCalendarDate('2026-12-29');

function size(season: number, episodes: number, firstEpisode?: number): SeasonSize {
  return { season, episodes, firstEpisode };
}

function placed(seasons: readonly SeasonSize[], watched = false): PlacedEpisode[] {
  return placedEpisodes(numberedAirings(seasons), PREMIERE, watched);
}

interface Show extends SplitShow {
  now?: Date;
}

function planFor({ now = NOW, ...show }: Show): SeasonPlan {
  return chooseSeasonPlan(layoutFactsOf(show, PREMIERE, now));
}

describe('chooseSeasonPlan', () => {
  describe('one TMDB season that TVMaze splits (Tokyo Revengers)', () => {
    const show: Show = {
      tvMaze: [size(1, 24), size(2, 13), size(3, 13), size(4, 13)],
      tmdb: [size(1, 63)],
      contested: [2, 3, 4],
    };

    it('takes every TVMaze season when only the first one is left in the database', () => {
      expect(planFor({ ...show, stored: placed([size(1, 24)]) })).toEqual({
        layout: SeasonLayout.TVMAZE,
        tvMazeSeasons: [1, 2, 3, 4],
        tmdbSeasons: [],
        seasonsStartingAlike: [1],
      });
    });

    it('takes every TVMaze season for a show that is not stored yet', () => {
      expect(planFor(show).layout).toBe(SeasonLayout.TVMAZE);
    });

    it('stays with one season when the database already holds it whole', () => {
      expect(planFor({ ...show, stored: placed([size(1, 63)]) })).toMatchObject({
        layout: SeasonLayout.TMDB,
        tvMazeSeasons: [],
        tmdbSeasons: [1],
      });
    });

    it('follows the watched episodes when both layouts are stored', () => {
      const stored = [
        ...placed([size(1, 24)], true),
        ...placed([size(1, 63)]).slice(24),
        ...placed([size(2, 13, 25)], true),
      ];

      expect(planFor({ ...show, stored }).layout).toBe(SeasonLayout.TVMAZE);
    });

    it('keeps the layout when a new episode reaches one source first', () => {
      const plan = planFor({
        ...show,
        tmdb: [size(1, 65)],
        stored: placed([size(1, 24), size(2, 13), size(3, 13), size(4, 13)]),
      });

      expect(plan.layout).toBe(SeasonLayout.TVMAZE);
    });
  });

  it('takes the TMDB seasons when TVMaze lists the show only in part (Doraemon)', () => {
    const plan = planFor({
      tvMaze: [size(1, 20), size(2, 20)],
      tmdb: [size(1, 90)],
      contested: [2],
      stored: placed([size(1, 20), size(2, 20)]),
    });

    expect(plan).toMatchObject({ layout: SeasonLayout.TMDB, tvMazeSeasons: [], tmdbSeasons: [1] });
  });

  it('leaves the mix alone when it already holds every episode (Futurama)', () => {
    const plan = planFor({
      tvMaze: [size(1, 20), size(11, 10), size(12, 10)],
      tmdb: [size(1, 20), size(8, 10), size(9, 10)],
      contested: [11, 12],
      stored: placed([size(1, 20), size(8, 10), size(9, 10)], true),
    });

    expect(plan).toMatchObject({
      layout: SeasonLayout.SHARED,
      tvMazeSeasons: [1],
      tmdbSeasons: [8, 9],
    });
  });

  it('keeps watched episodes in their TVMaze seasons (Money Heist)', () => {
    const tvMaze = [size(1, 15), size(3, 8), size(4, 8), size(5, 10)];
    const plan = planFor({
      tvMaze,
      tmdb: [size(1, 15), size(2, 16), size(3, 10)],
      contested: [3, 4, 5],
      stored: placed(tvMaze, true),
    });

    expect(plan).toEqual({
      layout: SeasonLayout.TVMAZE,
      tvMazeSeasons: [1, 3, 4, 5],
      tmdbSeasons: [],
      seasonsStartingAlike: [1],
    });
  });

  it('sees that the same number holds another episode', () => {
    const tvMaze = [size(1, 10), size(2, 10), size(3, 10)];
    const tmdb = [size(1, 5), size(2, 10), size(3, 15)];
    const show: Show = { tvMaze, tmdb, contested: [2] };

    expect(planFor({ ...show, stored: placed(tvMaze, true) }).layout).toBe(SeasonLayout.TVMAZE);
    expect(planFor({ ...show, stored: placed(tmdb, true) }).layout).toBe(SeasonLayout.TMDB);
  });

  it('keeps out seasons that are another show on TMDB', () => {
    const plan = planFor({
      tvMaze: [size(1, 8), size(2, 8), size(3, 8)],
      tmdb: [size(1, 8), size(2, 8)],
      contested: [3],
    });

    expect(plan).toMatchObject({ layout: SeasonLayout.SHARED, tvMazeSeasons: [1, 2] });
  });

  it('adds the announced season after the last TVMaze season', () => {
    const show: Show = {
      tvMaze: [size(1, 12), size(2, 12), size(3, 2)],
      tmdb: [size(1, 24)],
      contested: [2, 3],
      now: airDateOf(24, PREMIERE),
    };

    expect(planFor({ ...show, showStatus: ShowStatus.RETURNING_SERIES }).tvMazeSeasons).toEqual([
      1, 2, 3,
    ]);
    expect(planFor({ ...show, showStatus: ShowStatus.ENDED }).tvMazeSeasons).toEqual([1, 2]);
  });

  it('keeps a TMDB season that TVMaze does not have', () => {
    const plan = planFor({
      tvMaze: [size(1, 12), size(2, 12)],
      tmdb: [size(1, 24), size(5, 3)],
      contested: [2],
    });

    expect(plan).toMatchObject({
      layout: SeasonLayout.TVMAZE,
      tvMazeSeasons: [1, 2],
      tmdbSeasons: [5],
    });
  });

  describe('TVMaze seasons numbered by year (Naruto)', () => {
    const years = [size(2002, 13), size(2003, 51), size(2004, 36)];
    const show: Show = {
      tvMaze: years,
      tmdb: [size(1, 52), size(2, 48)],
      contested: [2002, 2003, 2004],
    };

    it('keeps the TMDB seasons even when every watched episode is stored under a year', () => {
      expect(planFor({ ...show, stored: placed(years, true) })).toMatchObject({
        layout: SeasonLayout.SHARED,
        tvMazeSeasons: [],
        tmdbSeasons: [1, 2],
      });
    });

    it('keeps every episode when TVMaze has a year next to its usual seasons', () => {
      const tvMaze = [size(1, 24), size(2, 13), size(2023, 5)];
      const mixed: Show = {
        tvMaze,
        tmdb: [size(1, 37), size(2, 5)],
        contested: [2, 2023],
        stored: placed(tvMaze, true),
      };

      expect(planFor(mixed)).toMatchObject({ tvMazeSeasons: [1, 2, 2023], tmdbSeasons: [] });
    });

    it.each([
      ['no contested season', { ...show, contested: [] }, placed(years, true), false],
      ['watched episodes outside the years', show, placed(show.tmdb, true), false],
      ['unwatched episodes stored under a year', show, placed(years), false],
      ['watched episodes stored under a year', show, placed(years, true), true],
      [
        'the next year that TMDB does not list yet',
        {
          tvMaze: [size(2023, 5), size(2024, 5)],
          tmdb: [size(2023, 5)],
          contested: [2024],
          showStatus: ShowStatus.RETURNING_SERIES,
        },
        placed([size(2023, 5), size(2024, 5)], true),
        false,
      ],
      ['a contested season without a year', { ...show, contested: [2, 2002] }, [], true],
    ])('decides whether to compare the lists: %s', (_name, sources, stored, expected) => {
      expect(needsComparison(layoutFactsOf(sources, PREMIERE, NOW), stored)).toBe(expected);
    });
  });
});
