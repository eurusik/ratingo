import * as fc from 'fast-check';

import {
  nextFailureCount,
  RESTART_BASE_DELAY_MS,
  RESTART_MAX_DELAY_MS,
  restartDelayMs,
  STABLE_RUN_MS,
} from './restart-policy';

describe('restart policy', () => {
  const failures = fc.integer({ min: 1, max: 1_000 });

  it('waits between the base and the maximum delay', () => {
    fc.assert(
      fc.property(failures, (count) => {
        const delay = restartDelayMs(count);
        expect(delay).toBeGreaterThanOrEqual(RESTART_BASE_DELAY_MS);
        expect(delay).toBeLessThanOrEqual(RESTART_MAX_DELAY_MS);
      }),
    );
  });

  it('never waits less after another failure', () => {
    fc.assert(
      fc.property(failures, (count) => {
        expect(restartDelayMs(count + 1)).toBeGreaterThanOrEqual(restartDelayMs(count));
      }),
    );
  });

  it('starts counting again after a stable run', () => {
    fc.assert(
      fc.property(
        failures,
        fc.integer({ min: STABLE_RUN_MS, max: 10 * STABLE_RUN_MS }),
        (count, ranFor) => {
          expect(nextFailureCount(count, ranFor)).toBe(1);
        },
      ),
    );
  });

  it('keeps counting crashes that come quickly', () => {
    fc.assert(
      fc.property(failures, fc.integer({ min: 0, max: STABLE_RUN_MS - 1 }), (count, ranFor) => {
        expect(nextFailureCount(count, ranFor)).toBe(count + 1);
      }),
    );
  });
});
