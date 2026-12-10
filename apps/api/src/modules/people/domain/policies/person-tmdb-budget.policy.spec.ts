import fc from 'fast-check';

import { PERSON_TMDB_PAUSE_SECONDS } from '../constants/person-tmdb-budget.constants';

import { pauseSecondsFor } from './person-tmdb-budget.policy';

describe('pauseSecondsFor', () => {
  it('pauses for the Retry-After rounded up to whole seconds', () => {
    fc.assert(
      fc.property(
        fc.integer({
          min: (PERSON_TMDB_PAUSE_SECONDS.MIN - 1) * 1000 + 1,
          max: PERSON_TMDB_PAUSE_SECONDS.MAX * 1000,
        }),
        (retryAfterMs) => {
          expect(pauseSecondsFor(retryAfterMs)).toBe(Math.ceil(retryAfterMs / 1000));
        },
      ),
    );
  });

  it('never pauses for longer than the maximum, however long TMDB asks', () => {
    fc.assert(
      fc.property(fc.integer({ min: PERSON_TMDB_PAUSE_SECONDS.MAX * 1000 + 1 }), (retryAfterMs) => {
        expect(pauseSecondsFor(retryAfterMs)).toBe(PERSON_TMDB_PAUSE_SECONDS.MAX);
      }),
    );
  });

  it('pauses for at least the minimum when TMDB asks for no wait', () => {
    expect(pauseSecondsFor(0)).toBe(PERSON_TMDB_PAUSE_SECONDS.MIN);
  });

  it('pauses for the default when TMDB gave no Retry-After', () => {
    expect(pauseSecondsFor(null)).toBe(PERSON_TMDB_PAUSE_SECONDS.DEFAULT);
    expect(pauseSecondsFor(Number.NaN)).toBe(PERSON_TMDB_PAUSE_SECONDS.DEFAULT);
  });
});
