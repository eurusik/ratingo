import * as fc from 'fast-check';

import { WATCH_PERIOD_VALUES, type WatchPeriodMode } from '../constants/watch-stats.constants';

import { MARK_PLACEMENT, placeMarks } from './watch-mark-placement.policy';
import { buildWatchStats } from './watch-stats.policy';
import { dayArb, marksArb, monthKeyArb, rewatchesArb, total } from './watch-stats.testing';

const TODAY = '2026-12-31';
const YEARS = ['2023', '2024', '2025', '2026'];

const historyArb = fc.record({ marks: marksArb, rewatches: rewatchesArb });
const modeArb = fc.constantFrom<WatchPeriodMode>(...WATCH_PERIOD_VALUES);

describe('watch statistics properties', () => {
  it('splits the total into movies and episodes, and into the chart and the rest', () => {
    fc.assert(
      fc.property(historyArb, modeArb, dayArb, (history, mode, today) => {
        const stats = buildWatchStats(history, { mode }, today);
        const { minutes, movies, episodes } = stats.totals;
        const onChart = total(stats.buckets.map((bucket) => bucket.minutes));
        expect(movies.minutes + episodes.minutes).toBe(minutes);
        expect(onChart + stats.offChartMinutes).toBe(minutes);
        expect(stats.offChartMinutes).toBeGreaterThanOrEqual(0);
      }),
    );
  });

  it('gives a month the same hours as its bar in the year', () => {
    fc.assert(
      fc.property(historyArb, monthKeyArb, (history, month) => {
        const year = buildWatchStats(history, { mode: 'year', at: month.slice(0, 4) }, TODAY);
        const { totals } = buildWatchStats(history, { mode: 'month', at: month }, TODAY);
        const bar = year.buckets.find(({ key }) => key === month);
        expect(bar).toMatchObject({
          minutes: totals.minutes,
          movies: totals.movies.count,
          episodes: totals.episodes.count,
        });
      }),
    );
  });

  it('adds the years and the views without a date up to all time', () => {
    fc.assert(
      fc.property(historyArb, (history) => {
        const years = YEARS.map(
          (at) => buildWatchStats(history, { mode: 'year', at }, TODAY).totals.minutes,
        );
        const undated = placeMarks(history.marks)
          .filter(({ placement }) => placement === MARK_PLACEMENT.UNDATED)
          .map(({ minutes }) => minutes);
        const all = buildWatchStats(history, { mode: 'all' }, TODAY);
        expect(total(years) + total(undated)).toBe(all.totals.minutes);
        expect(all.totals.minutes).toBe(total(history.marks.map(({ minutes }) => minutes)));
      }),
    );
  });

  it('lists titles that add up to the month and to each of its days', () => {
    fc.assert(
      fc.property(historyArb, monthKeyArb, (history, at) => {
        const { titles, totals, buckets } = buildWatchStats(history, { mode: 'month', at }, TODAY);
        expect(total(titles.map(({ minutes }) => minutes))).toBe(totals.minutes);
        expect(total(titles.map(({ count }) => count))).toBe(
          totals.movies.count + totals.episodes.count,
        );
        for (const { titles: ofDay, minutes } of buckets) {
          expect(total(ofDay.map((title) => title.minutes))).toBe(minutes);
        }
      }),
    );
  });

  it('opens a period that has views whenever there is one', () => {
    fc.assert(
      fc.property(
        historyArb,
        fc.constantFrom<WatchPeriodMode>('month', 'year'),
        (history, mode) => {
          const { period, totals } = buildWatchStats(history, { mode }, TODAY);
          const hasViews = totals.movies.count + totals.episodes.count > 0;
          expect(hasViews).toBe(period.latestWatchedKey !== null);
        },
      ),
    );
  });
});
