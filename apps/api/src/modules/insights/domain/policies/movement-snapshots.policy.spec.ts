import * as fc from 'fast-check';

import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';
import { WATCHERS_SNAPSHOT_RETENTION } from '@/modules/shared/contracts';

import {
  MOVEMENT_SNAPSHOT_MAX_LAG_DAYS,
  MOVEMENT_WINDOW_DAYS,
} from '../constants/movement-windows.constants';

import {
  movementTargetsOf,
  movementWatchersOf,
  snapshotRangesOf,
  type TitleWatchersPoint,
  watchersAtOrBefore,
} from './movement-snapshots.policy';

const TODAY = utcDateFromDayId('20261217');

function daysBefore(days: number, from: Date = TODAY): Date {
  return addUtcDays(from, -days);
}

function point(mediaItemId: string, date: Date, totalWatchers: number): TitleWatchersPoint {
  return { mediaItemId, snapshotDate: date, totalWatchers };
}

describe('movement windows and snapshot retention', () => {
  it('keep every day the 30- and 90-day windows compare as a daily snapshot', () => {
    const daily = [MOVEMENT_WINDOW_DAYS['30d'], MOVEMENT_WINDOW_DAYS['90d']];
    for (const windowDays of daily) {
      expect(2 * windowDays).toBeLessThan(WATCHERS_SNAPSHOT_RETENTION.DAILY_RETENTION_DAYS);
    }
  });
});

describe('movementTargetsOf', () => {
  it('truncates now to its UTC day and compares it with W and 2W days before', () => {
    expect(movementTargetsOf(addUtcDays(TODAY, 0.6), 90)).toEqual({
      now: TODAY,
      prev: daysBefore(90),
      prev2: daysBefore(180),
    });
  });
});

describe('snapshotRangesOf', () => {
  it('reads exactly the target days inside the daily window', () => {
    expect(snapshotRangesOf(movementTargetsOf(TODAY, 90))).toEqual([
      { from: TODAY, to: TODAY },
      { from: daysBefore(90), to: daysBefore(90) },
      { from: daysBefore(180), to: daysBefore(180) },
    ]);
  });

  it('reads the week before a target older than the daily window', () => {
    const ranges = snapshotRangesOf(movementTargetsOf(TODAY, 365));

    expect(ranges[1]).toEqual({
      from: daysBefore(365 + MOVEMENT_SNAPSHOT_MAX_LAG_DAYS),
      to: daysBefore(365),
    });
  });
});

describe('watchersAtOrBefore', () => {
  const points = [point('a', daysBefore(3), 10), point('a', daysBefore(5), 8)];

  it('takes the nearest earlier snapshot within the lag, never a later one', () => {
    expect(watchersAtOrBefore(points, TODAY, 6)).toBe(10);
    expect(watchersAtOrBefore([point('a', daysBefore(-1), 99)], TODAY, 6)).toBeUndefined();
    expect(watchersAtOrBefore([point('a', daysBefore(7), 1)], TODAY, 6)).toBeUndefined();
  });

  it('with no lag takes only the target day', () => {
    expect(watchersAtOrBefore(points, TODAY, 0)).toBeUndefined();
    expect(watchersAtOrBefore([point('a', TODAY, 4)], TODAY, 0)).toBe(4);
  });

  it('always returns the latest snapshot inside the lag before the target', () => {
    const entriesArb = fc.array(
      fc.record({ days: fc.integer({ min: -3, max: 12 }), watchers: fc.nat() }),
      { maxLength: 20 },
    );
    fc.assert(
      fc.property(entriesArb, fc.integer({ min: 0, max: 6 }), (raw, lagDays) => {
        const unique = [...new Map(raw.map((entry) => [entry.days, entry])).values()];
        const inLag = unique
          .filter((entry) => entry.days >= 0 && entry.days <= lagDays)
          .sort((a, b) => a.days - b.days);
        const titlePoints = unique.map((entry) =>
          point('a', daysBefore(entry.days), entry.watchers),
        );
        expect(watchersAtOrBefore(titlePoints, TODAY, lagDays)).toBe(inLag[0]?.watchers);
      }),
    );
  });
});

describe('movementWatchersOf', () => {
  it('keeps the exact-day rule of the daily window: a missing day is unknown, not the day before', () => {
    const targets = movementTargetsOf(TODAY, 30);
    const watchers = movementWatchersOf(
      [
        point('exact', TODAY, 30),
        point('exact', daysBefore(30), 20),
        point('exact', daysBefore(60), 10),
        point('missing-today', daysBefore(1), 30),
        point('missing-today', daysBefore(30), 20),
        point('missing-today', daysBefore(60), 10),
      ],
      targets,
    );

    expect([...watchers]).toEqual([['exact', { tNow: 30, tPrev: 20, tPrev2: 10 }]]);
  });

  it('uses the weekly point kept for targets older than the daily window', () => {
    const targets = movementTargetsOf(TODAY, 365);
    const watchers = movementWatchersOf(
      [
        point('weekly', TODAY, 300),
        point('weekly', daysBefore(368), 200),
        point('weekly', daysBefore(733), 100),
      ],
      targets,
    );

    expect(watchers.get('weekly')).toEqual({ tNow: 300, tPrev: 200, tPrev2: 100 });
  });

  it('gives every title either all three points or nothing, and has nothing for no history', () => {
    expect(movementWatchersOf([], movementTargetsOf(TODAY, 30)).size).toBe(0);
    const pointArb = fc.record({
      mediaItemId: fc.constantFrom('a', 'b', 'c'),
      days: fc.integer({ min: 0, max: 70 }),
      watchers: fc.nat(),
    });
    fc.assert(
      fc.property(fc.array(pointArb, { maxLength: 40 }), (raw) => {
        const targets = movementTargetsOf(TODAY, 30);
        const points = raw.map((entry) =>
          point(entry.mediaItemId, daysBefore(entry.days), entry.watchers),
        );
        for (const [mediaItemId] of movementWatchersOf(points, targets)) {
          const days = raw.filter((entry) => entry.mediaItemId === mediaItemId).map((e) => e.days);
          expect(days).toEqual(expect.arrayContaining([0, 30, 60]));
        }
      }),
    );
  });
});
