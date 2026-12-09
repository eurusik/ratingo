import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';

import { type PersonCredit } from '../entities/person-credit';
import {
  personCreditArb,
  uniquePersonCreditsArb,
} from '../testing/person-credit-arbitraries.testing';
import { comparePersonCreditKeys, personCreditKeyOf } from '../utils/person-credit-key';

import { diffPersonCredits, type PersonCreditDiff } from './person-credit-diff.policy';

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

function expectedAfterSync(
  stored: readonly PersonCredit[],
  fresh: readonly PersonCredit[],
): PersonCredit[] {
  const storedBaseline = new Map(stored.map((c) => [personCreditKeyOf(c), c.isBaseline]));
  return fresh
    .map((credit) => ({
      ...credit,
      isBaseline: storedBaseline.get(personCreditKeyOf(credit)) ?? credit.isBaseline,
    }))
    .sort(comparePersonCreditKeys);
}

describe('diffPersonCredits - properties', () => {
  it('turns the stored credits into the fresh ones when applied', () => {
    fc.assert(
      fc.property(creditsArb, creditsArb, (stored, fresh) => {
        expect(applyDiff(stored, diffPersonCredits(stored, fresh))).toEqual(
          expectedAfterSync(stored, fresh),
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
});
