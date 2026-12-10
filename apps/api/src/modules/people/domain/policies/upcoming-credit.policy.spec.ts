import * as fc from 'fast-check';

import { MovieStatus } from '@/common/enums/movie-status.enum';
import { ShowStatus } from '@/common/enums/show-status.enum';

import { isUpcomingCredit, type UpcomingCreditInput } from './upcoming-credit.policy';

const TODAY = '2026-12-09';

const credit = (overrides: Partial<UpcomingCreditInput> = {}): UpcomingCreditInput => ({
  releaseDate: null,
  isBaseline: false,
  catalogStatus: null,
  ...overrides,
});

describe('isUpcomingCredit', () => {
  it('treats a future date as upcoming regardless of the baseline flag or the catalog status', () => {
    expect(isUpcomingCredit(credit({ releaseDate: '2026-12-10', isBaseline: true }), TODAY)).toBe(
      true,
    );
    expect(
      isUpcomingCredit(
        credit({ releaseDate: '2027-01-01', catalogStatus: MovieStatus.RELEASED }),
        TODAY,
      ),
    ).toBe(true);
  });

  it('treats today and the past as released, whatever the catalog status says', () => {
    expect(isUpcomingCredit(credit({ releaseDate: TODAY }), TODAY)).toBe(false);
    expect(isUpcomingCredit(credit({ releaseDate: '1999-05-01' }), TODAY)).toBe(false);
    expect(
      isUpcomingCredit(
        credit({ releaseDate: '2026-12-09', catalogStatus: MovieStatus.IN_PRODUCTION }),
        TODAY,
      ),
    ).toBe(false);
  });

  it('keeps an undated credit upcoming when it is not in the baseline', () => {
    expect(isUpcomingCredit(credit(), TODAY)).toBe(true);
    expect(isUpcomingCredit(credit({ catalogStatus: ShowStatus.ENDED }), TODAY)).toBe(true);
  });

  it('drops an undated baseline credit unless the catalog title is pre-release', () => {
    expect(isUpcomingCredit(credit({ isBaseline: true }), TODAY)).toBe(false);
    expect(
      isUpcomingCredit(credit({ isBaseline: true, catalogStatus: MovieStatus.RELEASED }), TODAY),
    ).toBe(false);
    expect(
      isUpcomingCredit(
        credit({ isBaseline: true, catalogStatus: MovieStatus.POST_PRODUCTION }),
        TODAY,
      ),
    ).toBe(true);
    expect(
      isUpcomingCredit(credit({ isBaseline: true, catalogStatus: ShowStatus.PLANNED }), TODAY),
    ).toBe(true);
  });

  it('never marks a dated credit upcoming when its date is not after today', () => {
    const pastDateArb = fc
      .tuple(
        fc.integer({ min: 1900, max: 2025 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 28 }),
      )
      .map(
        ([year, month, day]) =>
          `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      );

    fc.assert(
      fc.property(
        pastDateArb,
        fc.boolean(),
        fc.constantFrom(null, MovieStatus.IN_PRODUCTION, MovieStatus.RELEASED),
        (releaseDate, isBaseline, catalogStatus) =>
          !isUpcomingCredit({ releaseDate, isBaseline, catalogStatus }, TODAY),
      ),
    );
  });
});
