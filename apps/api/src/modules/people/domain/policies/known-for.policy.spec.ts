import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';

import { CREDIT_GROUP, type CreditGroup } from '../constants/credit-group';
import { KNOWN_FOR_LIMIT } from '../constants/known-for.constants';
import { type PersonCredit } from '../entities/person-credit';
import {
  uniquePersonCreditsArb,
  withPermutation,
} from '../testing/person-credit-arbitraries.testing';
import { personCreditKeyOf } from '../utils/person-credit-key';

import { knownForGroupOf, rankKnownFor } from './known-for.policy';

const departmentArb = fc.option(
  fc.constantFrom('Acting', 'Directing', 'Writing', 'Creator', 'Production', 'constructor'),
  { nil: null },
);

const creditsArb = uniquePersonCreditsArb(30);

const ranksByKey = (credits: readonly PersonCredit[]): Map<string, number | null> =>
  new Map(credits.map((credit) => [personCreditKeyOf(credit), credit.knownForRank]));

function credit(titleTmdbId: number, overrides: Partial<PersonCredit> = {}): PersonCredit {
  return {
    mediaType: MediaType.MOVIE,
    titleTmdbId,
    creditGroups: [CREDIT_GROUP.ACTING],
    jobs: [],
    character: 'Ken',
    title: `Title ${titleTmdbId}`,
    originalTitle: null,
    posterPath: null,
    releaseDate: '2020-01-01',
    episodeCount: null,
    billingOrder: 0,
    genreIds: [18],
    voteCount: 1000,
    voteAverage: 7,
    popularity: 10,
    knownForRank: null,
    isBaseline: false,
    ...overrides,
  };
}

const rankOf = (credits: readonly PersonCredit[], titleTmdbId: number): number | null | undefined =>
  credits.find((c) => c.titleTmdbId === titleTmdbId)?.knownForRank;

describe('knownForGroupOf', () => {
  it.each<[string | null, CreditGroup | null]>([
    ['Acting', CREDIT_GROUP.ACTING],
    ['Directing', CREDIT_GROUP.DIRECTING],
    ['Writing', CREDIT_GROUP.WRITING],
    ['Creator', CREDIT_GROUP.CREATOR],
    ['Production', null],
    ['constructor', null],
    [null, null],
  ])('maps the department %p to %p', (department, group) => {
    expect(knownForGroupOf(department)).toBe(group);
  });
});

describe('rankKnownFor - examples', () => {
  it('puts a lead role in a popular film above a cameo in a bigger one', () => {
    const ranked = rankKnownFor(
      [
        credit(1, { voteCount: 30_000, billingOrder: 40 }),
        credit(2, { voteCount: 12_000, billingOrder: 0 }),
      ],
      'Acting',
    );
    expect(rankOf(ranked, 2)).toBe(1);
    expect(rankOf(ranked, 1)).toBe(2);
  });

  it('weighs a one-episode TV role below a main role on the same show size', () => {
    const ranked = rankKnownFor(
      [
        credit(1, { mediaType: MediaType.SHOW, episodeCount: 1, billingOrder: 0 }),
        credit(2, { mediaType: MediaType.SHOW, episodeCount: 60, billingOrder: 0 }),
      ],
      'Acting',
    );
    expect(rankOf(ranked, 2)).toBe(1);
  });

  it('ranks the directing work of a director before acting cameos', () => {
    const ranked = rankKnownFor(
      [
        credit(1, { voteCount: 40_000 }),
        credit(2, { creditGroups: [CREDIT_GROUP.DIRECTING], voteCount: 500 }),
      ],
      'Directing',
    );
    expect(rankOf(ranked, 2)).toBe(1);
    expect(rankOf(ranked, 1)).toBe(2);
  });

  it('treats an unknown average as unknown rather than zero', () => {
    const ranked = rankKnownFor(
      [credit(1, { voteAverage: 6.5 }), credit(2, { voteAverage: null })],
      'Acting',
    );
    expect(rankOf(ranked, 1)).toBe(1);
    expect(rankOf(ranked, 2)).toBe(2);
    const reversed = rankKnownFor(
      [credit(1, { voteAverage: 0 }), credit(2, { voteAverage: null })],
      'Acting',
    );
    expect(rankOf(reversed, 2)).toBe(1);
  });

  it('ranks credits with an unknown vote count after those with a known one', () => {
    const ranked = rankKnownFor(
      [credit(1, { voteCount: null, voteAverage: 9 }), credit(2, { voteCount: 3 })],
      'Acting',
    );
    expect(rankOf(ranked, 2)).toBe(1);
    expect(rankOf(ranked, 1)).toBe(2);
  });
});

describe('rankKnownFor - properties', () => {
  it('gives unique ranks 1..n with n = min(12, credits)', () => {
    fc.assert(
      fc.property(creditsArb, departmentArb, (credits, department) => {
        const ranks = rankKnownFor(credits, department)
          .flatMap((c) => (c.knownForRank === null ? [] : [c.knownForRank]))
          .sort((a, b) => a - b);
        const expectedCount = Math.min(KNOWN_FOR_LIMIT, credits.length);
        expect(ranks).toEqual(Array.from({ length: expectedCount }, (_, index) => index + 1));
      }),
    );
  });

  it('ranks only the credits it was given and keeps their order and fields', () => {
    fc.assert(
      fc.property(creditsArb, departmentArb, (credits, department) => {
        const ranked = rankKnownFor(credits, department);
        expect(ranked.map((c) => ({ ...c, knownForRank: null }))).toEqual(
          credits.map((c) => ({ ...c, knownForRank: null })),
        );
      }),
    );
  });

  it('is deterministic and independent of input order', () => {
    fc.assert(
      fc.property(withPermutation(creditsArb), departmentArb, ([credits, shuffled], department) => {
        expect(ranksByKey(rankKnownFor(shuffled, department))).toEqual(
          ranksByKey(rankKnownFor(credits, department)),
        );
      }),
    );
  });

  it('fills the first ranks with the known-for department before other groups', () => {
    fc.assert(
      fc.property(creditsArb, departmentArb, (credits, department) => {
        const group = knownForGroupOf(department);
        fc.pre(group !== null);
        const focusCount = credits.filter((c) =>
          c.creditGroups.includes(group as CreditGroup),
        ).length;
        const topRanked = rankKnownFor(credits, department).filter(
          (c) => c.knownForRank !== null && c.knownForRank <= Math.min(focusCount, KNOWN_FOR_LIMIT),
        );
        expect(topRanked.every((c) => c.creditGroups.includes(group as CreditGroup))).toBe(true);
      }),
    );
  });
});
