import * as fc from 'fast-check';

import { importedWatchTimeMs } from './imported-watch-time.policy';

const MIN_MS = -631_152_000_000;
const MAX_MS = 4_102_444_800_000;
const instant = fc.integer({ min: MIN_MS, max: MAX_MS });

describe('importedWatchTimeMs', () => {
  it('never returns a time after now', () => {
    fc.assert(
      fc.property(instant, fc.option(instant, { nil: null }), instant, (watched, air, now) => {
        expect(importedWatchTimeMs(watched, air, now)).toBeLessThanOrEqual(now);
      }),
    );
  });

  it('moves a watch time before airing up to the air date, capped at now', () => {
    fc.assert(
      fc.property(instant, instant, instant, (watched, air, now) => {
        expect(importedWatchTimeMs(watched, air, now)).toBe(Math.min(Math.max(watched, air), now));
      }),
    );
  });

  it('keeps a plausible watch time unchanged', () => {
    fc.assert(
      fc.property(instant, instant, (a, b) => {
        const [air, watched] = a <= b ? [a, b] : [b, a];
        expect(importedWatchTimeMs(watched, air, MAX_MS)).toBe(watched);
      }),
    );
  });

  it('returns null when the source has no watch time', () => {
    fc.assert(
      fc.property(fc.option(instant, { nil: null }), instant, (air, now) => {
        expect(importedWatchTimeMs(null, air, now)).toBeNull();
      }),
    );
  });
});
