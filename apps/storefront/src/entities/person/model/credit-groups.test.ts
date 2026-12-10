import fc from 'fast-check';
import type { CreditGroup, PersonGroupSummary } from '@/shared/api';
import { getDictionary } from '@/shared/i18n';
import { creditGroupHint, orderCreditGroups } from './credit-groups';

const ALL_GROUPS: CreditGroup[] = ['acting', 'directing', 'writing', 'creator'];

function summary(group: CreditGroup, total: number, upcoming = 0): PersonGroupSummary {
  return { group, total, movies: total, shows: 0, upcoming };
}

describe('orderCreditGroups', () => {
  it('puts the default group first, then the larger groups', () => {
    const groups = [summary('acting', 4), summary('writing', 10), summary('directing', 25)];

    expect(orderCreditGroups(groups, 'directing').map(({ group }) => group)).toEqual([
      'directing',
      'writing',
      'acting',
    ]);
  });

  it('leads with the default group even when another one is larger', () => {
    const groups = [summary('acting', 80), summary('directing', 3)];

    expect(orderCreditGroups(groups, 'directing').map(({ group }) => group)).toEqual([
      'directing',
      'acting',
    ]);
  });

  it('keeps a stable role order between groups of the same size', () => {
    const groups = [summary('acting', 5), summary('creator', 5), summary('writing', 5)];

    expect(orderCreditGroups(groups, null).map(({ group }) => group)).toEqual([
      'writing',
      'creator',
      'acting',
    ]);
  });

  it('returns the same groups in an order that does not depend on the input order', () => {
    const groupsArbitrary = fc
      .subarray(ALL_GROUPS, { minLength: 1 })
      .chain((groups) =>
        fc.tuple(
          fc.tuple(...groups.map((group) => fc.nat(200).map((total) => summary(group, total)))),
          fc.constantFrom<CreditGroup | null>(null, ...groups),
        ),
      );

    fc.assert(
      fc.property(groupsArbitrary, ([groups, defaultGroup]) => {
        const ordered = orderCreditGroups(groups, defaultGroup);
        const reordered = orderCreditGroups([...groups].reverse(), defaultGroup);
        expect(ordered).toEqual(reordered);
        expect(ordered).toHaveLength(groups.length);
        if (defaultGroup) expect(ordered[0].group).toBe(defaultGroup);
      }),
    );
  });

  it('leaves the given list untouched', () => {
    const groups = [summary('acting', 1), summary('directing', 9)];

    orderCreditGroups(groups, null);

    expect(groups.map(({ group }) => group)).toEqual(['acting', 'directing']);
  });
});

describe('creditGroupHint', () => {
  const uk = getDictionary('uk');
  const en = getDictionary('en');

  it.each([
    [summary('directing', 25, 2), '25 робіт · 2 скоро'],
    [summary('writing', 1), '1 робота'],
    [summary('creator', 3, 1), '3 роботи · 1 скоро'],
    [summary('acting', 4), '4 ролі'],
    [summary('acting', 21), '21 роль'],
    [summary('acting', 11, 3), '11 ролей · 3 скоро'],
  ])('describes %o in Ukrainian', (group, expected) => {
    expect(creditGroupHint(group, uk, 'uk')).toBe(expected);
  });

  it('describes a group in English', () => {
    expect(creditGroupHint(summary('directing', 25, 2), en, 'en')).toBe('25 titles · 2 soon');
    expect(creditGroupHint(summary('acting', 1), en, 'en')).toBe('1 role');
  });
});
