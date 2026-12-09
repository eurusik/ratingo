import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';

import { CREDIT_GROUP_VALUES } from '../constants/credit-group';
import { type UpcomingCreditCandidate } from '../entities/person-upcoming';
import { upcomingCandidate } from '../testing/person-library-fixtures.testing';
import { personCreditKeyOf } from '../utils/person-credit-key';

import { buildUpcomingTitles } from './person-upcoming.policy';

const RELEASE_DATES = ['2027-01-01', '2027-06-01', null, '2028-01-01'];

const groupsArb = fc.uniqueArray(fc.constantFrom(...CREDIT_GROUP_VALUES), {
  minLength: 1,
  maxLength: 4,
});

const candidateArb: fc.Arbitrary<UpcomingCreditCandidate> = fc
  .record({
    personTmdbId: fc.integer({ min: 1, max: 5 }),
    titleTmdbId: fc.integer({ min: 1, max: 8 }),
    mediaType: fc.constantFrom(MediaType.MOVIE, MediaType.SHOW),
    creditGroups: groupsArb,
    notifyGroups: fc.option(groupsArb, { nil: null }),
    popularity: fc.option(fc.integer({ min: 0, max: 50 }), { nil: null }),
  })
  .map((fields) =>
    upcomingCandidate({
      ...fields,
      releaseDate: RELEASE_DATES[fields.titleTmdbId % RELEASE_DATES.length],
    }),
  );

describe('buildUpcomingTitles - properties', () => {
  it('only lists people whose credit matches the roles of their follow', () => {
    fc.assert(
      fc.property(fc.array(candidateArb, { maxLength: 30 }), (candidates) => {
        const allowed = new Set(
          candidates
            .filter(
              (c) =>
                c.notifyGroups === null ||
                c.creditGroups.some((group) => c.notifyGroups?.includes(group)),
            )
            .map((c) => `${personCreditKeyOf(c)}|${c.personTmdbId}`),
        );
        return buildUpcomingTitles(candidates).every((title) =>
          title.people.every((person) =>
            allowed.has(`${personCreditKeyOf(title)}|${person.tmdbId}`),
          ),
        );
      }),
    );
  });

  it('lists each title once with dated titles before undated ones', () => {
    fc.assert(
      fc.property(fc.array(candidateArb, { maxLength: 30 }), (candidates) => {
        const titles = buildUpcomingTitles(candidates);
        const keys = titles.map(personCreditKeyOf);
        const firstUndated = titles.findIndex((title) => title.releaseDate === null);
        const datedAfterUndated =
          firstUndated >= 0 && titles.slice(firstUndated).some((t) => t.releaseDate !== null);
        return new Set(keys).size === keys.length && !datedAfterUndated;
      }),
    );
  });

  it('does not depend on the order of the candidates', () => {
    fc.assert(
      fc.property(fc.array(candidateArb, { maxLength: 20 }), (candidates) => {
        const reversed = [...candidates].reverse();
        return (
          JSON.stringify(buildUpcomingTitles(candidates).map(personCreditKeyOf)) ===
          JSON.stringify(buildUpcomingTitles(reversed).map(personCreditKeyOf))
        );
      }),
    );
  });
});
