import * as fc from 'fast-check';

import { CREDIT_GROUP, CREDIT_GROUP_VALUES, type CreditGroup } from '../constants/credit-group';
import { type PersonGroupSummary } from '../types/person-read.types';

import { pickDefaultCreditGroup } from './default-credit-group.policy';

function summary(group: CreditGroup, total: number): PersonGroupSummary {
  return { group, total, movies: total, shows: 0, upcoming: 0 };
}

const summariesArb = fc
  .uniqueArray(fc.constantFrom(...CREDIT_GROUP_VALUES), { maxLength: CREDIT_GROUP_VALUES.length })
  .chain((groups) =>
    fc.tuple(
      ...groups.map((group) => fc.integer({ min: 1, max: 500 }).map((n) => summary(group, n))),
    ),
  );

describe('pickDefaultCreditGroup', () => {
  it('prefers the known-for department group when it has credits', () => {
    const groups = [summary(CREDIT_GROUP.ACTING, 40), summary(CREDIT_GROUP.DIRECTING, 3)];

    expect(pickDefaultCreditGroup('Directing', groups)).toBe(CREDIT_GROUP.DIRECTING);
  });

  it('falls back to the largest group when the department group is empty', () => {
    const groups = [summary(CREDIT_GROUP.WRITING, 2), summary(CREDIT_GROUP.ACTING, 9)];

    expect(pickDefaultCreditGroup('Directing', groups)).toBe(CREDIT_GROUP.ACTING);
  });

  it('falls back to the largest group for departments with no credit group', () => {
    const groups = [summary(CREDIT_GROUP.WRITING, 5), summary(CREDIT_GROUP.CREATOR, 1)];

    expect(pickDefaultCreditGroup('Sound', groups)).toBe(CREDIT_GROUP.WRITING);
    expect(pickDefaultCreditGroup(null, groups)).toBe(CREDIT_GROUP.WRITING);
  });

  it('breaks size ties in canonical group order', () => {
    const groups = [summary(CREDIT_GROUP.CREATOR, 4), summary(CREDIT_GROUP.DIRECTING, 4)];

    expect(pickDefaultCreditGroup(null, groups)).toBe(CREDIT_GROUP.DIRECTING);
  });

  it('returns null when the person has no credits', () => {
    expect(pickDefaultCreditGroup('Acting', [])).toBeNull();
  });

  it('always returns a group that exists, and null only for no groups', () => {
    fc.assert(
      fc.property(
        fc.option(fc.constantFrom('Acting', 'Directing', 'Writing', 'Creator', 'Sound'), {
          nil: null,
        }),
        summariesArb,
        (department, groups) => {
          const picked = pickDefaultCreditGroup(department, groups);
          return picked === null
            ? groups.length === 0
            : groups.some((summaryItem) => summaryItem.group === picked);
        },
      ),
    );
  });
});
