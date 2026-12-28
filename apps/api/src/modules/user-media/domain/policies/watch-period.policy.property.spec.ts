import * as fc from 'fast-check';

import {
  bucketKeysOfMonth,
  bucketKeysOfYear,
  comparisonWindow,
  daysInMonth,
  previousPeriodKey,
} from './watch-period.policy';
import { dayArb, monthKeyArb } from './watch-stats.testing';

describe('watch period properties', () => {
  it('gives a month one bucket per day and a year one per month', () => {
    fc.assert(
      fc.property(monthKeyArb, (month) => {
        expect(bucketKeysOfMonth(month)).toHaveLength(daysInMonth(month));
        expect(bucketKeysOfYear(month.slice(0, 4))).toHaveLength(12);
      }),
    );
  });

  it('steps back through all twelve months to the same month a year earlier', () => {
    fc.assert(
      fc.property(monthKeyArb, (month) => {
        const yearEarlier = Array.from({ length: 12 }).reduce<string>(previousPeriodKey, month);
        expect(yearEarlier).toBe(`${Number(month.slice(0, 4)) - 1}${month.slice(4)}`);
      }),
    );
  });

  it('compares with days of the period right before, never with more days than have passed', () => {
    fc.assert(
      fc.property(dayArb, fc.constantFrom(4, 7), (today, keyLength) => {
        const key = today.slice(0, keyLength);
        const window = comparisonWindow(key, today);
        expect(window.firstDay.startsWith(previousPeriodKey(key))).toBe(true);
        expect(window.lastDay.startsWith(previousPeriodKey(key))).toBe(true);
        expect(window.lastDay.slice(keyLength) <= today.slice(keyLength)).toBe(true);
      }),
    );
  });
});
