import * as fc from 'fast-check';

import { MS_PER_MINUTE } from '@/common/constants';

import { PERSON_SYNC_RETRY_BACKOFF } from '../constants/person-sync.constants';

import { syncRetryDelayMs } from './person-sync-retry.policy';

const delayMinutes = (failCount: number): number => syncRetryDelayMs(failCount) / MS_PER_MINUTE;

describe('syncRetryDelayMs', () => {
  it('waits the base delay after the first failure', () => {
    expect(delayMinutes(1)).toBe(PERSON_SYNC_RETRY_BACKOFF.BASE_MINUTES);
  });

  it('doubles the delay with every further failure', () => {
    expect(delayMinutes(3)).toBe(PERSON_SYNC_RETRY_BACKOFF.BASE_MINUTES * 4);
  });

  it('never waits longer than the cap, however many failures there were', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 5_000 }), (failCount) => {
        const delay = delayMinutes(failCount);
        expect(delay).toBeGreaterThanOrEqual(PERSON_SYNC_RETRY_BACKOFF.BASE_MINUTES);
        expect(delay).toBeLessThanOrEqual(PERSON_SYNC_RETRY_BACKOFF.MAX_MINUTES);
      }),
    );
  });

  it('never waits less after more failures', () => {
    fc.assert(
      fc.property(fc.nat({ max: 200 }), fc.nat({ max: 200 }), (a, b) => {
        const [fewer, more] = a <= b ? [a, b] : [b, a];
        expect(delayMinutes(more)).toBeGreaterThanOrEqual(delayMinutes(fewer));
      }),
    );
  });
});
