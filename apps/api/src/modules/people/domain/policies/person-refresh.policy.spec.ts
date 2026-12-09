import * as fc from 'fast-check';

import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';

import { PERSON_REFRESH_AFTER_DAYS } from '../constants/person-sync.constants';

import { isRefreshDue, needsInteractiveSync } from './person-refresh.policy';

const NOW = utcDateFromDayId('20261209');
const SYNCED = utcDateFromDayId('20261208');

const optionalDateArb = fc.option(
  fc.date({ min: utcDateFromDayId('20200101'), max: NOW, noInvalidDate: true }),
  { nil: null },
);

const markersArb = fc.record({
  detailsSyncedAt: optionalDateArb,
  creditsSyncedAt: optionalDateArb,
  tmdbGoneAt: optionalDateArb,
});

describe('needsInteractiveSync', () => {
  it('syncs a stub that has never been enriched', () => {
    expect(
      needsInteractiveSync({ detailsSyncedAt: null, creditsSyncedAt: null, tmdbGoneAt: null }),
    ).toBe(true);
  });

  it('syncs a person whose credits were evicted', () => {
    expect(
      needsInteractiveSync({ detailsSyncedAt: SYNCED, creditsSyncedAt: null, tmdbGoneAt: null }),
    ).toBe(true);
  });

  it('leaves a fully synced person alone', () => {
    expect(
      needsInteractiveSync({ detailsSyncedAt: SYNCED, creditsSyncedAt: SYNCED, tmdbGoneAt: null }),
    ).toBe(false);
  });

  it('never calls TMDB on view for a person TMDB no longer has', () => {
    fc.assert(
      fc.property(markersArb, (markers) => {
        fc.pre(markers.tmdbGoneAt !== null);
        expect(needsInteractiveSync(markers)).toBe(false);
      }),
    );
  });
});

describe('isRefreshDue', () => {
  it('refreshes credits synced a week ago', () => {
    const weekAgo = addUtcDays(NOW, -PERSON_REFRESH_AFTER_DAYS);
    expect(
      isRefreshDue({ detailsSyncedAt: weekAgo, creditsSyncedAt: weekAgo, tmdbGoneAt: null }, NOW),
    ).toBe(true);
  });

  it('keeps credits synced yesterday', () => {
    expect(
      isRefreshDue({ detailsSyncedAt: SYNCED, creditsSyncedAt: SYNCED, tmdbGoneAt: null }, NOW),
    ).toBe(false);
  });

  it('rechecks a gone person a week after TMDB answered 404', () => {
    const weekAgo = addUtcDays(NOW, -PERSON_REFRESH_AFTER_DAYS);
    expect(
      isRefreshDue({ detailsSyncedAt: SYNCED, creditsSyncedAt: SYNCED, tmdbGoneAt: weekAgo }, NOW),
    ).toBe(true);
  });

  it('never refreshes in the background what has never been checked', () => {
    fc.assert(
      fc.property(markersArb, (markers) => {
        fc.pre(markers.creditsSyncedAt === null && markers.tmdbGoneAt === null);
        expect(isRefreshDue(markers, NOW)).toBe(false);
      }),
    );
  });
});
