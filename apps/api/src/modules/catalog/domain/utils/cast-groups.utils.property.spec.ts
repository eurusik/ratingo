import * as fc from 'fast-check';

import {
  ANTHOLOGY_MAIN_CAST_SIZE,
  MOVIE_MAIN_CAST_SIZE,
  RECURRING_MIN_EPISODES,
} from '../constants/credit-grouping.constants';
import { castCreditsArb } from '../testing/title-credits-fixtures.testing';
import { type CastEntry, type TitleCastCredit } from '../types/title-credits.types';

import { groupMovieCast, groupShowCast } from './cast-groups.utils';

interface PersonFacts {
  billing: number;
  position: number;
  episodes: number;
}

function factsByPerson(cast: readonly TitleCastCredit[]): Map<number, PersonFacts> {
  const facts = new Map<number, PersonFacts>();
  for (const credit of cast) {
    const known = facts.get(credit.tmdbId);
    const billing = credit.billingOrder ?? Number.MAX_SAFE_INTEGER;
    const episodes = credit.episodeCount ?? 0;
    facts.set(credit.tmdbId, {
      billing: Math.min(known?.billing ?? billing, billing),
      position: Math.min(known?.position ?? credit.position, credit.position),
      episodes: Math.max(known?.episodes ?? episodes, episodes),
    });
  }
  return facts;
}

function idsOf(entries: readonly CastEntry[]): number[] {
  return entries.map((entry) => entry.tmdbId);
}

function sortedIds(ids: readonly number[]): number[] {
  return [...ids].sort((a, b) => a - b);
}

const totalEpisodesArb = fc.option(fc.integer({ min: 0, max: 150 }), { nil: null });

describe('cast grouping - properties', () => {
  it('lists every movie cast member once, the first ten by billing as main', () => {
    fc.assert(
      fc.property(castCreditsArb, (cast) => {
        const facts = factsByPerson(cast);
        const { main, other } = groupMovieCast(cast);
        const listed = [...idsOf(main), ...idsOf(other)];

        expect(sortedIds(listed)).toEqual(sortedIds([...facts.keys()]));
        expect(main).toHaveLength(Math.min(MOVIE_MAIN_CAST_SIZE, facts.size));
        const rank = (id: number): PersonFacts => facts.get(id)!;
        for (const mainId of idsOf(main)) {
          for (const otherId of idsOf(other)) {
            const a = rank(mainId);
            const b = rank(otherId);
            expect(
              a.billing < b.billing || (a.billing === b.billing && a.position < b.position),
            ).toBe(true);
          }
        }
      }),
    );
  });

  it('splits a show cast into main, recurring and guest without losing anyone', () => {
    fc.assert(
      fc.property(castCreditsArb, totalEpisodesArb, (cast, totalEpisodes) => {
        const facts = factsByPerson(cast);
        const groups = groupShowCast(cast, totalEpisodes);
        const listed = [...idsOf(groups.main), ...idsOf(groups.recurring), ...idsOf(groups.guest)];

        expect(sortedIds(listed)).toEqual(sortedIds([...facts.keys()]));
        for (const id of idsOf(groups.recurring)) {
          expect(facts.get(id)!.episodes).toBeGreaterThanOrEqual(RECURRING_MIN_EPISODES);
        }
        for (const id of idsOf(groups.guest)) {
          expect(facts.get(id)!.episodes).toBeLessThan(RECURRING_MIN_EPISODES);
        }
        const recurringEpisodes = idsOf(groups.recurring).map((id) => facts.get(id)!.episodes);
        expect(recurringEpisodes).toEqual([...recurringEpisodes].sort((a, b) => b - a));
      }),
    );
  });

  it('puts in main exactly the people in at least half of the episodes, else the first eight by billing', () => {
    fc.assert(
      fc.property(castCreditsArb, totalEpisodesArb, (cast, totalEpisodes) => {
        const facts = factsByPerson(cast);
        const reference =
          totalEpisodes !== null && totalEpisodes > 0
            ? totalEpisodes
            : Math.max(0, ...[...facts.values()].map((fact) => fact.episodes));
        const episodesUnknown = cast.every((credit) => credit.episodeCount === null);
        const qualifying = [...facts.entries()]
          .filter(([, fact]) => fact.episodes > 0 && fact.episodes * 2 >= reference)
          .map(([id]) => id);
        const groups = groupShowCast(cast, totalEpisodes);

        const expected = episodesUnknown
          ? { mainByBilling: false, main: sortedIds([...facts.keys()]) }
          : qualifying.length > 0
            ? { mainByBilling: false, main: sortedIds(qualifying) }
            : {
                mainByBilling: facts.size > 0,
                main: idsOf(groupMovieCast(cast).main).slice(0, ANTHOLOGY_MAIN_CAST_SIZE),
              };
        const mainIds = idsOf(groups.main);

        expect({
          mainByBilling: groups.mainByBilling,
          main: groups.mainByBilling ? mainIds : sortedIds(mainIds),
        }).toEqual(expected);
      }),
    );
  });
});
