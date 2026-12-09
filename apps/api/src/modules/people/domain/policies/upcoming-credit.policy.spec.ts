import * as fc from 'fast-check';

import { isUpcomingCredit } from './upcoming-credit.policy';

const TODAY = '2026-12-09';

describe('isUpcomingCredit', () => {
  it('treats a future date as upcoming regardless of the baseline flag', () => {
    expect(isUpcomingCredit({ releaseDate: '2026-12-10', isBaseline: true }, TODAY)).toBe(true);
    expect(isUpcomingCredit({ releaseDate: '2027-01-01', isBaseline: false }, TODAY)).toBe(true);
  });

  it('treats today and the past as released', () => {
    expect(isUpcomingCredit({ releaseDate: TODAY, isBaseline: false }, TODAY)).toBe(false);
    expect(isUpcomingCredit({ releaseDate: '1999-05-01', isBaseline: false }, TODAY)).toBe(false);
  });

  it('keeps an undated credit upcoming only when it is not in the baseline', () => {
    expect(isUpcomingCredit({ releaseDate: null, isBaseline: false }, TODAY)).toBe(true);
    expect(isUpcomingCredit({ releaseDate: null, isBaseline: true }, TODAY)).toBe(false);
  });

  it('never marks a dated credit upcoming when its date is not after today', () => {
    const pastDateArb = fc
      .tuple(
        fc.integer({ min: 1900, max: 2025 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 28 }),
      )
      .map(
        ([year, month, day]) =>
          `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      );

    fc.assert(
      fc.property(pastDateArb, fc.boolean(), (releaseDate, isBaseline) => {
        return !isUpcomingCredit({ releaseDate, isBaseline }, TODAY);
      }),
    );
  });
});
