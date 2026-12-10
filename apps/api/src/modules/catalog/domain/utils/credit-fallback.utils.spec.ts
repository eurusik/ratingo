import { castCredit, crewCredit } from '../testing/title-credits-fixtures.testing';

import { castCountWithFallback, withShortCreditsFallback } from './credit-fallback.utils';

describe('withShortCreditsFallback', () => {
  const full = { cast: [castCredit({ tmdbId: 1 })], crew: [] };
  const short = { cast: [castCredit({ tmdbId: 2 })], crew: [crewCredit({ tmdbId: 3 })] };

  it('keeps each stored kind and falls back only for an empty one', () => {
    expect(withShortCreditsFallback(full, short)).toEqual({ cast: full.cast, crew: short.crew });
  });

  it('counts the stored cast, or the short cast when nothing is stored', () => {
    expect(castCountWithFallback(87, 10)).toBe(87);
    expect(castCountWithFallback(0, 10)).toBe(10);
  });
});
