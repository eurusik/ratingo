import * as fc from 'fast-check';

import { VISITOR_KIND, type VisitorKind } from '@/common/enums/visitor-kind.enum';
import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';

import { PERSON_REFRESH_AFTER_DAYS } from '../constants/person-sync.constants';

import {
  isStoredPageOnlyVisitor,
  isRefreshDue,
  needsInteractiveSync,
  planViewRefresh,
  VIEW_REFRESH,
  type PersonRetryMarkers,
  type ViewRefresh,
} from './person-refresh.policy';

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
  syncRetryAt: optionalDateArb,
});

const never = { detailsSyncedAt: null, creditsSyncedAt: null, tmdbGoneAt: null, syncRetryAt: null };

describe('needsInteractiveSync', () => {
  it('syncs a stub that has never been enriched', () => {
    expect(needsInteractiveSync(never, NOW)).toBe(true);
  });

  it('syncs a person whose credits were evicted', () => {
    expect(needsInteractiveSync({ ...never, detailsSyncedAt: SYNCED }, NOW)).toBe(true);
  });

  it('leaves a fully synced person alone', () => {
    expect(
      needsInteractiveSync({ ...never, detailsSyncedAt: SYNCED, creditsSyncedAt: SYNCED }, NOW),
    ).toBe(false);
  });

  it('never calls TMDB on view for a person TMDB no longer has', () => {
    fc.assert(
      fc.property(markersArb, (markers) => {
        fc.pre(markers.tmdbGoneAt !== null);
        expect(needsInteractiveSync(markers, NOW)).toBe(false);
      }),
    );
  });

  it('serves a failing stub while its retry time is in the future', () => {
    expect(needsInteractiveSync({ ...never, syncRetryAt: addUtcDays(NOW, 1) }, NOW)).toBe(false);
  });

  it('tries a failing stub again once its retry time has come', () => {
    expect(needsInteractiveSync({ ...never, syncRetryAt: NOW }, NOW)).toBe(true);
    expect(needsInteractiveSync({ ...never, syncRetryAt: addUtcDays(NOW, -1) }, NOW)).toBe(true);
  });

  it('never syncs on view while in backoff, whatever else is missing', () => {
    fc.assert(
      fc.property(markersArb, (markers) => {
        const inBackoff = { ...markers, syncRetryAt: addUtcDays(NOW, 1) };
        expect(needsInteractiveSync(inBackoff, NOW)).toBe(false);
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

const visitorArb = fc.constantFrom<VisitorKind>(...Object.values(VISITOR_KIND));
const viewersLikeHumansArb = fc.constantFrom<VisitorKind>(
  VISITOR_KIND.HUMAN,
  VISITOR_KIND.SEARCH,
  VISITOR_KIND.AI_SEARCH,
);
const storedPageOnlyArb = fc.constantFrom<VisitorKind>(
  VISITOR_KIND.AI_TRAINING,
  VISITOR_KIND.OTHER_BOT,
);

function legacyViewRefresh(markers: PersonRetryMarkers, now: Date): ViewRefresh {
  if (needsInteractiveSync(markers, now)) return VIEW_REFRESH.INTERACTIVE;
  return isRefreshDue(markers, now) ? VIEW_REFRESH.BACKGROUND : VIEW_REFRESH.NONE;
}

describe('planViewRefresh', () => {
  it('keeps the old human behaviour for people, search engines and AI search agents', () => {
    fc.assert(
      fc.property(markersArb, viewersLikeHumansArb, (markers, visitor) => {
        expect(planViewRefresh(markers, NOW, visitor)).toBe(legacyViewRefresh(markers, NOW));
      }),
    );
  });

  it('never syncs or queues for AI training crawlers and other bots', () => {
    fc.assert(
      fc.property(markersArb, storedPageOnlyArb, (markers, visitor) => {
        expect([VIEW_REFRESH.NONE, VIEW_REFRESH.SKIPPED_FOR_BOT]).toContain(
          planViewRefresh(markers, NOW, visitor),
        );
      }),
    );
  });

  it('marks a bot view as skipped exactly when a person would have synced', () => {
    fc.assert(
      fc.property(markersArb, storedPageOnlyArb, (markers, visitor) => {
        expect(planViewRefresh(markers, NOW, visitor) === VIEW_REFRESH.SKIPPED_FOR_BOT).toBe(
          needsInteractiveSync(markers, NOW),
        );
      }),
    );
  });

  it('only syncs interactively when the person needs it, whoever looks', () => {
    fc.assert(
      fc.property(markersArb, visitorArb, (markers, visitor) => {
        fc.pre(planViewRefresh(markers, NOW, visitor) === VIEW_REFRESH.INTERACTIVE);
        expect(needsInteractiveSync(markers, NOW)).toBe(true);
      }),
    );
  });

  it('serves a stub to a GPTBot visit as it is', () => {
    expect(planViewRefresh(never, NOW, VISITOR_KIND.AI_TRAINING)).toBe(
      VIEW_REFRESH.SKIPPED_FOR_BOT,
    );
  });

  it('syncs a stub for Googlebot', () => {
    expect(planViewRefresh(never, NOW, VISITOR_KIND.SEARCH)).toBe(VIEW_REFRESH.INTERACTIVE);
  });
});

describe('isStoredPageOnlyVisitor', () => {
  it.each([
    [VISITOR_KIND.HUMAN, false],
    [VISITOR_KIND.SEARCH, false],
    [VISITOR_KIND.AI_SEARCH, false],
    [VISITOR_KIND.AI_TRAINING, true],
    [VISITOR_KIND.OTHER_BOT, true],
  ])('%s gets the stored page only: %s', (visitor, expected) => {
    expect(isStoredPageOnlyVisitor(visitor)).toBe(expected);
  });
});
