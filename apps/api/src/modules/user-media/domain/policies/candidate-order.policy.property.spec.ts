import * as fc from 'fast-check';

import { yearMatchesFirst } from './candidate-order.policy';

const candidate = fc.record({
  id: fc.integer(),
  year: fc.option(fc.integer({ min: 1900, max: 2100 }), { nil: null }),
});
const distinctCandidates = fc.uniqueArray(candidate, { selector: ({ id }) => id });
const near = (year: number | null, target: number): boolean =>
  year !== null && Math.abs(year - target) <= 1;

describe('yearMatchesFirst', () => {
  it('keeps every candidate exactly once', () => {
    fc.assert(
      fc.property(distinctCandidates, fc.integer({ min: 1900, max: 2100 }), (list, year) => {
        const ordered = yearMatchesFirst(list, year);
        expect([...ordered].sort((a, b) => a.id - b.id)).toEqual(
          [...list].sort((a, b) => a.id - b.id),
        );
      }),
    );
  });

  it('puts every candidate within a year of the file before the others, in their original order', () => {
    fc.assert(
      fc.property(fc.array(candidate), fc.integer({ min: 1900, max: 2100 }), (list, year) => {
        const ordered = yearMatchesFirst(list, year);
        const matching = list.filter((c) => near(c.year, year));
        expect(ordered.slice(0, matching.length)).toEqual(matching);
        expect(ordered.slice(matching.length)).toEqual(list.filter((c) => !near(c.year, year)));
      }),
    );
  });

  it('leaves the order alone when the file has no year', () => {
    fc.assert(
      fc.property(fc.array(candidate), (list) => {
        expect(yearMatchesFirst(list, null)).toEqual(list);
      }),
    );
  });
});
