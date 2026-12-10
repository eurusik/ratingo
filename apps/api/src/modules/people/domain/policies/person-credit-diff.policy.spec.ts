import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';

import { type PersonCredit } from '../entities/person-credit';
import {
  personCreditArb,
  uniquePersonCreditsArb,
} from '../testing/person-credit-arbitraries.testing';
import { comparePersonCreditKeys, personCreditKeyOf } from '../utils/person-credit-key';

import {
  diffPersonCredits,
  hasAudienceMetricMoved,
  type PersonCreditDiff,
} from './person-credit-diff.policy';

const creditsArb = uniquePersonCreditsArb(20);

function applyDiff(stored: readonly PersonCredit[], diff: PersonCreditDiff): PersonCredit[] {
  const byKey = new Map(stored.map((credit) => [personCreditKeyOf(credit), credit]));
  for (const key of diff.deletes) {
    byKey.delete(personCreditKeyOf(key));
  }
  for (const credit of [...diff.updates, ...diff.inserts]) {
    byKey.set(personCreditKeyOf(credit), credit);
  }
  return [...byKey.values()].sort(comparePersonCreditKeys);
}

const AUDIENCE_METRICS = ['voteCount', 'voteAverage', 'popularity'] as const;

function withNeutralAudienceMetrics(credit: PersonCredit): PersonCredit {
  return { ...credit, voteCount: null, voteAverage: null, popularity: null, isBaseline: false };
}

describe('diffPersonCredits - properties', () => {
  it('turns the stored credits into the fresh ones when applied, apart from audience drift', () => {
    fc.assert(
      fc.property(creditsArb, creditsArb, (stored, fresh) => {
        const synced = applyDiff(stored, diffPersonCredits(stored, fresh));
        const sortedFresh = [...fresh].sort(comparePersonCreditKeys);
        expect(synced.map(withNeutralAudienceMetrics)).toEqual(
          sortedFresh.map(withNeutralAudienceMetrics),
        );
      }),
    );
  });

  it('keeps every audience metric within the tolerance of TMDB, or the stored value when TMDB has none', () => {
    fc.assert(
      fc.property(creditsArb, creditsArb, (stored, fresh) => {
        const storedByKey = new Map(stored.map((c) => [personCreditKeyOf(c), c]));
        const syncedByKey = new Map(
          applyDiff(stored, diffPersonCredits(stored, fresh)).map((c) => [personCreditKeyOf(c), c]),
        );
        for (const freshCredit of fresh) {
          const key = personCreditKeyOf(freshCredit);
          const synced = syncedByKey.get(key)!;
          for (const metric of AUDIENCE_METRICS) {
            const freshValue = freshCredit[metric];
            const isExpected =
              freshValue === null
                ? synced[metric] === (storedByKey.get(key)?.[metric] ?? null)
                : !hasAudienceMetricMoved(synced[metric], freshValue);
            expect(isExpected).toBe(true);
          }
        }
      }),
    );
  });

  it('keeps the stored baseline flag of titles it already had', () => {
    fc.assert(
      fc.property(creditsArb, creditsArb, (stored, fresh) => {
        const storedBaseline = new Map(stored.map((c) => [personCreditKeyOf(c), c.isBaseline]));
        const kept = applyDiff(stored, diffPersonCredits(stored, fresh)).filter((credit) =>
          storedBaseline.has(personCreditKeyOf(credit)),
        );
        expect(kept.map((credit) => credit.isBaseline)).toEqual(
          kept.map((credit) => storedBaseline.get(personCreditKeyOf(credit))),
        );
      }),
    );
  });

  it('finds nothing to do when nothing changed', () => {
    fc.assert(
      fc.property(creditsArb, (credits) => {
        expect(diffPersonCredits(credits, credits)).toEqual({
          inserts: [],
          updates: [],
          deletes: [],
        });
      }),
    );
  });

  it('updates only titles whose stored fields changed', () => {
    fc.assert(
      fc.property(creditsArb, creditsArb, (stored, fresh) => {
        const storedByKey = new Map(stored.map((c) => [personCreditKeyOf(c), c]));
        for (const update of diffPersonCredits(stored, fresh).updates) {
          const before = storedByKey.get(personCreditKeyOf(update));
          expect(before).toBeDefined();
          expect(update).not.toEqual(before);
        }
      }),
    );
  });

  it('sorts every list by title key', () => {
    fc.assert(
      fc.property(creditsArb, creditsArb, (stored, fresh) => {
        const diff = diffPersonCredits(stored, fresh);
        for (const list of [diff.inserts, diff.updates, diff.deletes]) {
          expect([...list].sort(comparePersonCreditKeys)).toEqual(list);
        }
      }),
    );
  });

  it('ignores a change of the baseline flag alone', () => {
    fc.assert(
      fc.property(personCreditArb, (credit) => {
        const diff = diffPersonCredits([credit], [{ ...credit, isBaseline: !credit.isBaseline }]);
        expect(diff.updates).toEqual([]);
      }),
    );
  });
});

describe('diffPersonCredits - examples', () => {
  const stored: PersonCredit = {
    mediaType: MediaType.SHOW,
    titleTmdbId: 60622,
    creditGroups: ['acting'],
    jobs: [],
    character: 'Lorne Malvo',
    title: 'Fargo',
    originalTitle: 'Fargo',
    posterPath: '/6U9CPeD8obHzweikFhiLhpc7YBT.jpg',
    releaseDate: '2014-04-15',
    episodeCount: 10,
    billingOrder: 0,
    genreIds: [80, 18],
    voteCount: 3000,
    voteAverage: 8.3,
    popularity: 50,
    knownForRank: 2,
    isBaseline: true,
  };

  it('updates a title when a new group appears and keeps it baseline', () => {
    const fresh = {
      ...stored,
      creditGroups: ['acting', 'directing'],
      isBaseline: false,
    } as PersonCredit;
    expect(diffPersonCredits([stored], [fresh])).toEqual({
      inserts: [],
      updates: [{ ...fresh, isBaseline: true }],
      deletes: [],
    });
  });

  it('deletes a title TMDB no longer lists', () => {
    expect(diffPersonCredits([stored], [])).toEqual({
      inserts: [],
      updates: [],
      deletes: [{ mediaType: MediaType.SHOW, titleTmdbId: 60622 }],
    });
  });

  it('ignores audience numbers that drift within the tolerance', () => {
    const drifted = { ...stored, voteCount: 3200, voteAverage: 8.1, popularity: 54 };
    expect(diffPersonCredits([stored], [drifted]).updates).toEqual([]);
  });

  it('updates a title when an audience number moves beyond the tolerance', () => {
    const grown = { ...stored, voteCount: 4000 };
    expect(diffPersonCredits([stored], [grown]).updates).toEqual([grown]);
  });

  it('keeps stored audience numbers TMDB no longer reports', () => {
    const fresh = { ...stored, title: 'Fargo (2014)', voteCount: null, popularity: null };
    expect(diffPersonCredits([stored], [fresh]).updates).toEqual([
      { ...fresh, voteCount: 3000, popularity: 50 },
    ]);
  });

  it('counts a first known audience number as a change', () => {
    const unrated = { ...stored, voteCount: null };
    expect(diffPersonCredits([unrated], [stored]).updates).toEqual([stored]);
  });
});
