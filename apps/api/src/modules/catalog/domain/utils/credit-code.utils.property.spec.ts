import * as fc from 'fast-check';

import { creditCodeOf } from './credit-code.utils';
import { distinctPeopleCount } from './credit-counts.utils';

describe('credit codes and counts - properties', () => {
  it('gives a snake case code that is stable when coded again', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 40 }), (label) => {
        const code = creditCodeOf(label);
        expect(code).toMatch(/^([a-z0-9]+(_[a-z0-9]+)*)?$/);
        expect(creditCodeOf(code)).toBe(code);
      }),
    );
  });

  it('ignores case and surrounding spaces of a TMDB label', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[A-Za-z0-9 &-]{0,30}$/), (label) => {
        expect(creditCodeOf(`  ${label.toUpperCase()} `)).toBe(creditCodeOf(label.toLowerCase()));
      }),
    );
  });

  it('counts each person once', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 30 }), { maxLength: 60 }), (ids) => {
        expect(distinctPeopleCount(ids.map((tmdbId) => ({ tmdbId })))).toBe(new Set(ids).size);
      }),
    );
  });
});
