import fc from 'fast-check';

import { middayUtcOfCalendarDate } from '@/common/utils/date.util';

import { episodeKey } from './episode-key';
import {
  type PlacedEpisode,
  type SeasonLayoutFacts,
  type SeasonPlan,
} from './models/season-layout.model';
import { renumberedEpisodes } from './renumbered-episodes';
import { chooseSeasonPlan } from './season-layout';
import {
  layoutFactsOf,
  type NumberedAiring,
  numberedAirings,
  placedEpisodes,
  type SeasonSize,
} from './season-layout.testing';

const PREMIERE = middayUtcOfCalendarDate('2005-01-05');
const NOW = middayUtcOfCalendarDate('2026-12-29');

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
  return placedEpisodes(airings, PREMIERE);
}

function factsOf(
  tvMaze: SeasonSize[],
  tmdb: SeasonSize[],
  stored: PlacedEpisode[],
): SeasonLayoutFacts {
  const contested = tvMaze.map(({ season }) => season).filter((season) => season > tmdb.length);
  return layoutFactsOf({ tvMaze, tmdb, contested, stored }, PREMIERE, NOW);
}

function planFor(tvMaze: SeasonSize[], tmdb: SeasonSize[], stored: PlacedEpisode[]): SeasonPlan {
  return chooseSeasonPlan(factsOf(tvMaze, tmdb, stored));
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

  it('sends every stored episode to the number its airing has in the plan', () => {
    fc.assert(
      fc.property(twoSplits, fc.boolean(), fc.nat(60), ({ tvMaze, tmdb }, storedByTmdb, kept) => {
        const airings = numberedAirings(storedByTmdb ? tmdb : tvMaze).slice(0, kept);
        const facts = factsOf(tvMaze, tmdb, placedFrom(airings));
        const plan = chooseSeasonPlan(facts);
        const shown = new Map(
          shownBy(plan, tvMaze, tmdb).map((airing) => [airing.ordinal, airing]),
        );
        const moves = new Map(
          renumberedEpisodes(plan, facts).map(({ from, to }) => [episodeKey(from), episodeKey(to)]),
        );

        for (const { season, number, ordinal } of airings) {
          const from = episodeKey({ seasonNumber: season, number });
          const next = shown.get(ordinal);
          expect(moves.get(from) ?? from).toBe(
            next && episodeKey({ seasonNumber: next.season, number: next.number }),
          );
        }
      }),
    );
  });

  it('moves nothing again once the moves are stored', () => {
    fc.assert(
      fc.property(twoSplits, fc.nat(60), ({ tvMaze, tmdb }, kept) => {
        const stored = placedFrom(numberedAirings(tvMaze).slice(0, kept));
        const facts = factsOf(tvMaze, tmdb, stored);
        const plan = chooseSeasonPlan(facts);
        const moves = new Map(
          renumberedEpisodes(plan, facts).map(({ from, to }) => [episodeKey(from), to]),
        );
        const movedRows = stored.map((row) => ({ ...row, ...moves.get(episodeKey(row)) }));

        expect(renumberedEpisodes(plan, { ...facts, stored: movedRows })).toEqual([]);
      }),
    );
  });

  it('sends every episode stored under a year to its TMDB number', () => {
    fc.assert(
      fc.property(twoSplits, fc.nat(60), ({ tvMaze, tmdb }, kept) => {
        const years = tvMaze.map((size) => ({ ...size, season: 2000 + size.season }));
        const airings = numberedAirings(years).slice(0, kept);
        const facts = layoutFactsOf(
          {
            tvMaze: years,
            tmdb,
            contested: years.map(({ season }) => season),
            stored: placedEpisodes(airings, PREMIERE, true),
          },
          PREMIERE,
          NOW,
        );
        const plan = chooseSeasonPlan(facts);

        expect(plan.tvMazeSeasons).toEqual([]);
        expect(renumberedEpisodes(plan, facts).map(({ to }) => to)).toEqual(
          numberedAirings(tmdb)
            .slice(0, airings.length)
            .map(({ season, number }) => ({ seasonNumber: season, number })),
        );
      }),
    );
  });
});
