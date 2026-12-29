import fc from 'fast-check';

import { ShowStatus } from '@/common/enums/show-status.enum';
import { middayUtcOfCalendarDate } from '@/common/utils/date.util';

import { alignableScheduledEpisodes, alignableTmdbEpisodes } from './alignable-episodes';
import { alignEpisodes } from './episode-alignment';
import { type PlacedEpisode, type SeasonPlan } from './models/season-layout.model';
import { chooseSeasonPlan } from './season-layout';
import {
  airDateOf,
  type NumberedAiring,
  numberedAirings,
  type SeasonSize,
  tmdbSeasonEpisodes,
  tvMazeSchedule,
} from './season-layout.testing';

const PREMIERE = middayUtcOfCalendarDate('2005-01-05');
const NOW_MS = middayUtcOfCalendarDate('2026-12-29').getTime();

function splitAt(total: number, cuts: readonly number[]): SeasonSize[] {
  const edges = [...new Set([0, ...cuts.map((cut) => 1 + (cut % (total - 1))), total])].sort(
    (a, b) => a - b,
  );
  return edges
    .slice(1)
    .map((edge, index) => ({ season: index + 1, episodes: edge - edges[index] }));
}

const twoSplits = fc
  .record({
    total: fc.integer({ min: 4, max: 60 }),
    tvMazeCuts: fc.array(fc.nat(), { maxLength: 4 }),
    tmdbCuts: fc.array(fc.nat(), { maxLength: 4 }),
  })
  .map(({ total, tvMazeCuts, tmdbCuts }) => ({
    total,
    tvMaze: splitAt(total, tvMazeCuts),
    tmdb: splitAt(total, tmdbCuts),
  }))
  .filter(({ tvMaze, tmdb }) => tvMaze.length > tmdb.length);

function shownBy(plan: SeasonPlan, tvMaze: SeasonSize[], tmdb: SeasonSize[]): NumberedAiring[] {
  return [
    ...numberedAirings(tvMaze).filter(({ season }) => plan.tvMazeSeasons.includes(season)),
    ...numberedAirings(tmdb).filter(({ season }) => plan.tmdbSeasons.includes(season)),
  ];
}

function placedFrom(airings: readonly NumberedAiring[]): PlacedEpisode[] {
  return airings.map(({ season, number, ordinal }) => ({
    seasonNumber: season,
    number,
    airDate: airDateOf(ordinal, PREMIERE),
    watched: false,
  }));
}

function planFor(tvMaze: SeasonSize[], tmdb: SeasonSize[], stored: PlacedEpisode[]): SeasonPlan {
  const ours = alignableScheduledEpisodes(tvMazeSchedule(tvMaze, PREMIERE));
  const localized = tmdbSeasonEpisodes(tmdb, PREMIERE);
  const theirs = alignableTmdbEpisodes(localized, localized);
  return chooseSeasonPlan({
    tvMaze: ours,
    tmdb: theirs,
    pairs: alignEpisodes(ours, theirs).pairs,
    tmdbSeasons: tmdb.map(({ season }) => season),
    contestedSeasons: tvMaze.map(({ season }) => season).filter((season) => season > tmdb.length),
    showStatus: ShowStatus.ENDED,
    stored,
    nowMs: NOW_MS,
  });
}

describe('chooseSeasonPlan properties', () => {
  it('shows every episode once, however the two sources split the show', () => {
    fc.assert(
      fc.property(twoSplits, ({ total, tvMaze, tmdb }) => {
        const ordinals = shownBy(planFor(tvMaze, tmdb, []), tvMaze, tmdb)
          .map(({ ordinal }) => ordinal)
          .sort((a, b) => a - b);

        expect(ordinals).toEqual(Array.from({ length: total }, (_, index) => index + 1));
      }),
    );
  });

  it('chooses the same seasons again once they are stored', () => {
    fc.assert(
      fc.property(twoSplits, fc.nat(60), ({ tvMaze, tmdb }, kept) => {
        const first = planFor(tvMaze, tmdb, placedFrom(numberedAirings(tvMaze).slice(0, kept)));
        const second = planFor(tvMaze, tmdb, placedFrom(shownBy(first, tvMaze, tmdb)));

        expect(shownBy(second, tvMaze, tmdb)).toEqual(shownBy(first, tvMaze, tmdb));
      }),
    );
  });
});
