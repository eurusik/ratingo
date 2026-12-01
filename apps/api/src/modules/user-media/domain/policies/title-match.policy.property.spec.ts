import * as fc from 'fast-check';

import { normalizeTitle, pickTitleMatch, type TitleCandidate } from './title-match.policy';

const yearArb = fc.integer({ min: 1900, max: 2100 });
const titleArb = fc.string({ minLength: 1, maxLength: 40 });
const candidateArb: fc.Arbitrary<TitleCandidate> = fc.record({
  tmdbId: fc.integer({ min: 1, max: 1_000_000 }),
  title: fc.option(titleArb, { nil: null }),
  originalTitle: fc.option(titleArb, { nil: null }),
  year: fc.option(yearArb, { nil: null }),
});
const candidatesArb = fc.array(candidateArb, { maxLength: 8 });

describe('normalizeTitle - property tests', () => {
  it('is idempotent', () => {
    fc.assert(
      fc.property(titleArb, (title) => {
        const once = normalizeTitle(title);
        expect(normalizeTitle(once)).toBe(once);
      }),
    );
  });

  it('ignores letter case and surrounding punctuation', () => {
    fc.assert(
      fc.property(titleArb, (title) => {
        expect(normalizeTitle(`  «${title.toUpperCase()}»!`)).toBe(
          normalizeTitle(title.toLowerCase()),
        );
      }),
    );
  });
});

describe('pickTitleMatch - property tests', () => {
  it('only returns one of the candidates, within a year of the query and with an equal title', () => {
    fc.assert(
      fc.property(candidatesArb, titleArb, yearArb, (candidates, title, year) => {
        const match = pickTitleMatch(candidates, { title, year });
        if (match === null) return;
        expect(candidates).toContain(match);
        expect(match.year).not.toBeNull();
        expect(Math.abs((match.year ?? 0) - year)).toBeLessThanOrEqual(1);
        const titles = [match.title, match.originalTitle].filter((t): t is string => t !== null);
        expect(titles.map(normalizeTitle)).toContain(normalizeTitle(title));
      }),
    );
  });

  it('finds a candidate that carries the exact title and year', () => {
    fc.assert(
      fc.property(candidatesArb, titleArb, yearArb, (others, title, year) => {
        fc.pre(normalizeTitle(title) !== '');
        const exact: TitleCandidate = { tmdbId: 0, title, originalTitle: null, year };
        const match = pickTitleMatch([...others, exact], { title, year });
        expect(match).not.toBeNull();
        expect(match?.year).toBe(year);
      }),
    );
  });
});

describe('pickTitleMatch with the year of a watched episode - property tests', () => {
  it('never picks a show that premiered more than a year after the episode', () => {
    fc.assert(
      fc.property(candidatesArb, titleArb, yearArb, (candidates, title, year) => {
        const match = pickTitleMatch(candidates, { title, year, yearSource: 'episode' });
        if (match === null) return;
        expect(match.year).not.toBeNull();
        expect(match.year ?? 0).toBeLessThanOrEqual(year + 1);
      }),
    );
  });

  it('picks the matching show that premiered closest to the episode year', () => {
    fc.assert(
      fc.property(
        titleArb,
        yearArb,
        fc.array(fc.integer({ min: 0, max: 40 }), { minLength: 1, maxLength: 6 }),
        (title, year, yearsBefore) => {
          fc.pre(normalizeTitle(title) !== '');
          const candidates = yearsBefore.map((before, index) => ({
            tmdbId: index + 1,
            title,
            originalTitle: null,
            year: year - before,
          }));
          const match = pickTitleMatch(candidates, { title, year, yearSource: 'episode' });
          expect(match?.year).toBe(year - Math.min(...yearsBefore));
        },
      ),
    );
  });
});
