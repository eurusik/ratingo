import * as fc from 'fast-check';

import { NOON_IN_KYIV as NOW, minutesBefore } from '@/modules/user-actions/push.testing';

import { mayBeWronglyGone } from './push-gone.policy';

describe('mayBeWronglyGone', () => {
  it('doubts the answer only during the first ten minutes of a device', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100_000 }), (minutes) => {
        expect(mayBeWronglyGone({ createdAt: minutesBefore(NOW, minutes) }, NOW)).toBe(
          minutes < 10,
        );
      }),
    );
  });
});
