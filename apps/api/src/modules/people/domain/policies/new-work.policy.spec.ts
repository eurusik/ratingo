import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';
import { MovieStatus } from '@/common/enums/movie-status.enum';
import { ShowStatus } from '@/common/enums/show-status.enum';
import { addUtcDays, startOfUtcDay, utcDateFromDayId } from '@/common/utils/date.util';

import { CREDIT_GROUP } from '../constants/credit-group';
import { NEW_WORK_RECENT_RELEASE_DAYS } from '../constants/new-work.constants';
import { personCreditArb } from '../testing/person-credit-arbitraries.testing';

import { isNewWork, isPreReleaseCatalogStatus, type NewWorkCredit } from './new-work.policy';

const HALF_DAY = 0.5;
const NOW = addUtcDays(utcDateFromDayId('20261209'), HALF_DAY);

const nowArb = fc.date({
  min: utcDateFromDayId('20000101'),
  max: utcDateFromDayId('20301231'),
  noInvalidDate: true,
});
const catalogStatusArb = fc.option(
  fc.constantFrom<string>(...Object.values(MovieStatus), ...Object.values(ShowStatus)),
  { nil: null },
);

const daysFromToday = (days: number, now = NOW): string =>
  addUtcDays(startOfUtcDay(now), days).toISOString().slice(0, 10);

function credit(overrides: Partial<NewWorkCredit> = {}): NewWorkCredit {
  return {
    mediaType: MediaType.MOVIE,
    creditGroups: [CREDIT_GROUP.ACTING],
    character: 'Ken',
    genreIds: [18],
    releaseDate: daysFromToday(90),
    episodeCount: null,
    isBaseline: false,
    ...overrides,
  };
}

const check = (overrides: Partial<NewWorkCredit>, catalogStatus: string | null = null): boolean =>
  isNewWork({ credit: credit(overrides), isAdult: false, catalogStatus, now: NOW });

describe('isNewWork - examples', () => {
  it('accepts a role in a film coming out in three months', () => {
    expect(check({})).toBe(true);
  });

  it('accepts a film released within the last 30 days, including day 30', () => {
    expect(check({ releaseDate: daysFromToday(-NEW_WORK_RECENT_RELEASE_DAYS) })).toBe(true);
    expect(check({ releaseDate: daysFromToday(-NEW_WORK_RECENT_RELEASE_DAYS - 1) })).toBe(false);
  });

  it('accepts a missing date only for a title the catalog holds as pre-release', () => {
    expect(check({ releaseDate: null }, MovieStatus.POST_PRODUCTION)).toBe(true);
    expect(check({ releaseDate: null }, ShowStatus.PLANNED)).toBe(true);
    expect(check({ releaseDate: null }, MovieStatus.RELEASED)).toBe(false);
    expect(check({ releaseDate: null }, ShowStatus.ENDED)).toBe(false);
    expect(check({ releaseDate: null }, ShowStatus.CANCELED)).toBe(false);
    expect(check({ releaseDate: null }, null)).toBe(false);
  });

  it('rejects a one-episode guest role on a show that already aired', () => {
    const guest = { mediaType: MediaType.SHOW, episodeCount: 1, releaseDate: daysFromToday(-3) };
    expect(check(guest)).toBe(false);
    expect(check({ ...guest, episodeCount: 2 })).toBe(true);
    expect(check({ ...guest, episodeCount: null })).toBe(false);
  });

  it('accepts a one-episode role on a show that has not aired yet', () => {
    expect(
      check({ mediaType: MediaType.SHOW, episodeCount: 1, releaseDate: daysFromToday(40) }),
    ).toBe(true);
    expect(
      check(
        { mediaType: MediaType.SHOW, episodeCount: 1, releaseDate: null },
        ShowStatus.IN_PRODUCTION,
      ),
    ).toBe(true);
  });

  it('accepts a one-episode director of an aired show', () => {
    expect(
      check({
        mediaType: MediaType.SHOW,
        creditGroups: [CREDIT_GROUP.DIRECTING],
        character: null,
        episodeCount: 1,
        releaseDate: daysFromToday(-3),
      }),
    ).toBe(true);
  });

  it('rejects talk-show and self appearances but keeps other roles on the same credit', () => {
    expect(check({ character: 'Self' })).toBe(false);
    expect(check({ genreIds: [10767] })).toBe(false);
    expect(
      check({ character: 'Himself', creditGroups: [CREDIT_GROUP.ACTING, CREDIT_GROUP.DIRECTING] }),
    ).toBe(true);
  });

  it('rejects baseline and adult credits', () => {
    expect(check({ isBaseline: true })).toBe(false);
    expect(isNewWork({ credit: credit(), isAdult: true, catalogStatus: null, now: NOW })).toBe(
      false,
    );
  });

  it('treats an unreadable date as missing', () => {
    expect(check({ releaseDate: 'soon' })).toBe(false);
    expect(check({ releaseDate: 'soon' }, MovieStatus.PLANNED)).toBe(true);
    expect(check({ releaseDate: '2027-02-30' })).toBe(false);
  });
});

describe('isPreReleaseCatalogStatus', () => {
  it.each([
    [MovieStatus.RUMORED, true],
    [MovieStatus.PLANNED, true],
    [MovieStatus.IN_PRODUCTION, true],
    [MovieStatus.POST_PRODUCTION, true],
    [ShowStatus.PLANNED, true],
    [ShowStatus.IN_PRODUCTION, true],
    [MovieStatus.RELEASED, false],
    [MovieStatus.CANCELED, false],
    [ShowStatus.RETURNING_SERIES, false],
    [ShowStatus.ENDED, false],
    [ShowStatus.PILOT, false],
    [null, false],
  ])('treats %p as pre-release: %p', (status, expected) => {
    expect(isPreReleaseCatalogStatus(status)).toBe(expected);
  });
});

describe('isNewWork - properties', () => {
  it('is never true for a baseline credit', () => {
    fc.assert(
      fc.property(
        personCreditArb,
        catalogStatusArb,
        nowArb,
        fc.boolean(),
        (c, status, now, adult) => {
          expect(
            isNewWork({
              credit: { ...c, isBaseline: true },
              isAdult: adult,
              catalogStatus: status,
              now,
            }),
          ).toBe(false);
        },
      ),
    );
  });

  it('is never true for an adult title', () => {
    fc.assert(
      fc.property(personCreditArb, catalogStatusArb, nowArb, (c, status, now) => {
        expect(isNewWork({ credit: c, isAdult: true, catalogStatus: status, now })).toBe(false);
      }),
    );
  });

  it('is never true for a release more than 30 days before today', () => {
    fc.assert(
      fc.property(
        personCreditArb,
        catalogStatusArb,
        nowArb,
        fc.integer({ min: NEW_WORK_RECENT_RELEASE_DAYS + 1, max: 20_000 }),
        (c, status, now, daysAgo) => {
          const releaseDate = daysFromToday(-daysAgo, now);
          expect(
            isNewWork({
              credit: { ...c, releaseDate },
              isAdult: false,
              catalogStatus: status,
              now,
            }),
          ).toBe(false);
        },
      ),
    );
  });

  it('is never true for an undated title the catalog does not hold as pre-release', () => {
    fc.assert(
      fc.property(personCreditArb, catalogStatusArb, nowArb, (c, status, now) => {
        fc.pre(!isPreReleaseCatalogStatus(status));
        expect(
          isNewWork({
            credit: { ...c, releaseDate: null },
            isAdult: false,
            catalogStatus: status,
            now,
          }),
        ).toBe(false);
      }),
    );
  });

  it('is true for every non-acting role on an upcoming title', () => {
    fc.assert(
      fc.property(
        personCreditArb,
        nowArb,
        fc.integer({ min: 0, max: 3650 }),
        (c, now, daysAhead) => {
          fc.pre(c.creditGroups.some((group) => group !== CREDIT_GROUP.ACTING));
          const upcoming = { ...c, isBaseline: false, releaseDate: daysFromToday(daysAhead, now) };
          expect(isNewWork({ credit: upcoming, isAdult: false, catalogStatus: null, now })).toBe(
            true,
          );
        },
      ),
    );
  });
});
