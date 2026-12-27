import * as fc from 'fast-check';

import {
  correctedViewingTimeMs,
  EARLIEST_VIEWING_MS,
  VIEWING_DATE_TOLERANCE_MS,
} from './viewing-date.policy';

const NOW_MS = 1_798_329_600_000;

describe('correctedViewingTimeMs', () => {
  it('keeps every possible past time as it is', () => {
    fc.assert(
      fc.property(fc.integer({ min: EARLIEST_VIEWING_MS, max: NOW_MS }), (chosen) => {
        expect(correctedViewingTimeMs(chosen, NOW_MS)).toBe(chosen);
      }),
    );
  });

  it('takes a time ahead of the server clock by up to a day as now', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: VIEWING_DATE_TOLERANCE_MS }), (ahead) => {
        expect(correctedViewingTimeMs(NOW_MS + ahead, NOW_MS)).toBe(NOW_MS);
      }),
    );
  });

  it('refuses a date in the future', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10 * VIEWING_DATE_TOLERANCE_MS }), (beyond) => {
        const chosen = NOW_MS + VIEWING_DATE_TOLERANCE_MS + beyond;
        expect(correctedViewingTimeMs(chosen, NOW_MS)).toBeNull();
      }),
    );
  });

  it.each([EARLIEST_VIEWING_MS - 1, Number.NaN, Number.NEGATIVE_INFINITY])(
    'refuses %p, which is not a possible date',
    (chosen) => {
      expect(correctedViewingTimeMs(chosen, NOW_MS)).toBeNull();
    },
  );
});
