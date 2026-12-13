import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';

import { CREDIT_GROUP, CREDIT_GROUP_VALUES } from '../constants/credit-group';

import {
  isCountableIn,
  isEpisodicIn,
  isReleasedCredit,
  isUncreditedIn,
  type CountableCredit,
} from './countable-credit.policy';

const TODAY = '2026-12-12';

const credit = (overrides: Partial<CountableCredit> = {}): CountableCredit => ({
  mediaType: MediaType.MOVIE,
  releaseDate: '2020-01-01',
  episodeCount: null,
  character: null,
  ...overrides,
});

const guestSpot = credit({ mediaType: MediaType.SHOW, episodeCount: 1 });

describe('isReleasedCredit', () => {
  it('treats today and the past as released', () => {
    expect(isReleasedCredit(credit({ releaseDate: TODAY }), TODAY)).toBe(true);
    expect(isReleasedCredit(credit({ releaseDate: '1994-06-23' }), TODAY)).toBe(true);
  });

  it('never treats a future or missing date as released', () => {
    expect(isReleasedCredit(credit({ releaseDate: '2026-12-13' }), TODAY)).toBe(false);
    expect(isReleasedCredit(credit({ releaseDate: null }), TODAY)).toBe(false);
  });
});

describe('isEpisodicIn', () => {
  it('marks a show role with fewer than two episodes as episodic in acting, directing and writing', () => {
    expect(isEpisodicIn(guestSpot, CREDIT_GROUP.ACTING)).toBe(true);
    expect(isEpisodicIn(guestSpot, CREDIT_GROUP.DIRECTING)).toBe(true);
    expect(isEpisodicIn(guestSpot, CREDIT_GROUP.WRITING)).toBe(true);
    expect(isEpisodicIn({ ...guestSpot, episodeCount: 0 }, CREDIT_GROUP.ACTING)).toBe(true);
  });

  it('never marks the creator of a show as episodic', () => {
    expect(isEpisodicIn(guestSpot, CREDIT_GROUP.CREATOR)).toBe(false);
  });

  it('keeps recurring show roles, movies and unknown episode counts', () => {
    expect(isEpisodicIn({ ...guestSpot, episodeCount: 2 }, CREDIT_GROUP.ACTING)).toBe(false);
    expect(isEpisodicIn({ ...guestSpot, episodeCount: null }, CREDIT_GROUP.ACTING)).toBe(false);
    expect(isEpisodicIn(credit({ episodeCount: 1 }), CREDIT_GROUP.ACTING)).toBe(false);
  });
});

describe('isUncreditedIn', () => {
  it.each(['Mr. Vivian (uncredited)', 'Guard (Uncredited)', 'Himself (UNCREDITED)'])(
    'marks "%s" as uncredited acting',
    (character) => {
      expect(isUncreditedIn(credit({ character }), CREDIT_GROUP.ACTING)).toBe(true);
    },
  );

  it('keeps credited and voice roles', () => {
    expect(isUncreditedIn(credit({ character: 'Woody (voice)' }), CREDIT_GROUP.ACTING)).toBe(false);
    expect(isUncreditedIn(credit({ character: null }), CREDIT_GROUP.ACTING)).toBe(false);
  });

  it('keeps the other roles of a credit that has an uncredited cameo', () => {
    const cameo = credit({ character: 'Man at the bus stop (uncredited)' });

    expect(isUncreditedIn(cameo, CREDIT_GROUP.DIRECTING)).toBe(false);
    expect(isCountableIn(cameo, CREDIT_GROUP.DIRECTING, TODAY)).toBe(true);
  });
});

describe('isCountableIn', () => {
  it('counts a released lead role', () => {
    expect(isCountableIn(credit({ character: 'Forrest Gump' }), CREDIT_GROUP.ACTING, TODAY)).toBe(
      true,
    );
  });

  it('drops unreleased, episodic and uncredited roles', () => {
    expect(isCountableIn(credit({ releaseDate: null }), CREDIT_GROUP.ACTING, TODAY)).toBe(false);
    expect(isCountableIn(guestSpot, CREDIT_GROUP.ACTING, TODAY)).toBe(false);
    expect(
      isCountableIn(credit({ character: 'Waiter (uncredited)' }), CREDIT_GROUP.ACTING, TODAY),
    ).toBe(false);
  });

  const creditArb = fc.record({
    mediaType: fc.constantFrom(MediaType.MOVIE, MediaType.SHOW),
    releaseDate: fc.constantFrom(null, '1990-01-01', TODAY, '2027-01-01'),
    episodeCount: fc.option(fc.integer({ min: 0, max: 300 })),
    character: fc.constantFrom(null, 'Lead', 'Lead (voice)', 'Extra (uncredited)'),
  });

  it('never counts an unreleased credit in any group', () => {
    fc.assert(
      fc.property(
        creditArb.filter((input) => !isReleasedCredit(input, TODAY)),
        fc.constantFrom(...CREDIT_GROUP_VALUES),
        (input, group) => {
          expect(isCountableIn(input, group, TODAY)).toBe(false);
        },
      ),
    );
  });

  it('counts the creator of any released title whatever the episodes or character', () => {
    fc.assert(
      fc.property(creditArb, (input) => {
        expect(isCountableIn(input, CREDIT_GROUP.CREATOR, TODAY)).toBe(
          isReleasedCredit(input, TODAY),
        );
      }),
    );
  });
});
