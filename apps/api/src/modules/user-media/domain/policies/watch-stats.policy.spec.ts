import { MediaType } from '@/common/enums/media-type.enum';

import {
  type TitleRewatch,
  type WatchHistory,
  type WatchMark,
} from '../entities/watch-stats.entity';

import { buildWatchStats } from './watch-stats.policy';
import { markOf } from './watch-stats.testing';

const TODAY = '2026-12-12';

const movie = (mediaItemId: string, day: string, overrides: Partial<WatchMark> = {}): WatchMark =>
  markOf({ mediaItemId, type: MediaType.MOVIE, day, minutes: 120, ...overrides });

const historyOf = (
  marks: WatchMark[],
  rewatches: WatchHistory['rewatches'] = [],
): WatchHistory => ({ marks, rewatches });

describe('building watch statistics', () => {
  it('opens the current month when something was watched in it', () => {
    const history = historyOf([movie('a', '2026-11-05'), movie('b', '2026-12-01')]);

    expect(buildWatchStats(history, { mode: 'month' }, TODAY).period).toEqual({
      mode: 'month',
      key: '2026-12',
      isCurrent: true,
      hasPrevious: true,
      hasNext: false,
      latestWatchedKey: '2026-12',
    });
  });

  it('opens the last month with views while the new one is empty', () => {
    const history = historyOf([movie('a', '2026-12-20')]);

    expect(buildWatchStats(history, { mode: 'month' }, '2027-01-01').period).toMatchObject({
      key: '2026-12',
      isCurrent: false,
      hasPrevious: false,
      hasNext: true,
    });
    const january = buildWatchStats(history, { mode: 'month', at: '2027-01' }, '2027-01-01');
    expect(january.totals.minutes).toBe(0);
    expect(january.period).toMatchObject({
      isCurrent: true,
      hasPrevious: true,
      latestWatchedKey: '2026-12',
    });
  });

  it('answers a newcomer with an empty current month', () => {
    const stats = buildWatchStats(historyOf([]), { mode: 'month' }, TODAY);

    expect(stats).toMatchObject({
      isEmptyHistory: true,
      comparison: null,
      titles: [],
      period: { key: '2026-12', hasPrevious: false, latestWatchedKey: null },
    });
    expect(stats.buckets).toHaveLength(31);
  });

  it('compares a running month with the same days of the one before', () => {
    const history = historyOf([
      movie('a', '2026-11-12', { minutes: 100 }),
      movie('b', '2026-11-13', { minutes: 70 }),
      movie('c', '2026-12-02', { minutes: 90 }),
    ]);

    expect(buildWatchStats(history, { mode: 'month' }, TODAY).comparison).toEqual({
      key: '2026-11',
      basis: 'same_days',
      minutes: 100,
    });
  });

  it('has nothing to compare the first month with', () => {
    const history = historyOf([movie('a', '2026-12-02')]);

    expect(buildWatchStats(history, { mode: 'month' }, TODAY).comparison).toBeNull();
    expect(buildWatchStats(history, { mode: 'all' }, TODAY).comparison).toBeNull();
  });

  it('counts a season marked at once in the month but not on a day', () => {
    const history = historyOf([
      markOf({ count: 10, minutes: 500 }),
      markOf({ count: 2, minutes: 100, day: '2026-12-11' }),
    ]);

    const month = buildWatchStats(history, { mode: 'month' }, TODAY);
    expect(month.totals.episodes).toEqual({ count: 12, minutes: 600, repeats: 0 });
    expect(month.offChartMinutes).toBe(500);
    expect(month.titles).toEqual([
      { mediaItemId: 'show', minutes: 600, count: 12, isRepeat: false, atOnceCount: 10 },
    ]);
    expect(month.buckets.filter(({ minutes }) => minutes > 0)).toEqual([
      {
        key: '2026-12-11',
        movies: 0,
        episodes: 2,
        minutes: 100,
        titles: [{ mediaItemId: 'show', minutes: 100, count: 2, isRepeat: false }],
      },
    ]);

    const year = buildWatchStats(history, { mode: 'year' }, TODAY);
    expect(year.offChartMinutes).toBe(0);
    expect(year.buckets.at(-1)).toMatchObject({ key: '2026-12', minutes: 600, titles: [] });
  });

  it('counts views without a date only for all time', () => {
    const history = historyOf([
      movie('a', '2026-12-02', { isDateKnown: false }),
      movie('b', '2024-03-01'),
    ]);

    expect(buildWatchStats(history, { mode: 'year', at: '2026' }, TODAY).totals.minutes).toBe(0);
    const all = buildWatchStats(history, { mode: 'all' }, TODAY);
    expect(all.totals.movies.count).toBe(2);
    expect(all.offChartMinutes).toBe(120);
    expect(all.buckets.map(({ key }) => key)).toEqual(['2024', '2025', '2026']);
  });

  it('draws no years when no view has a date', () => {
    const history = historyOf([movie('a', '2026-12-02', { isDateKnown: false })]);

    expect(buildWatchStats(history, { mode: 'all' }, TODAY).buckets).toEqual([]);
    expect(buildWatchStats(history, { mode: 'month' }, TODAY)).toMatchObject({
      isEmptyHistory: false,
      period: { key: '2026-12', latestWatchedKey: null },
    });
  });

  it('adds up a title seen for the first time and again', () => {
    const history = historyOf([
      movie('a', '2026-12-02'),
      movie('a', '2026-12-03', { isRepeat: true }),
      movie('b', '2026-12-03', { isRepeat: true }),
    ]);

    const { titles, totals } = buildWatchStats(history, { mode: 'month' }, TODAY);
    expect(totals.movies).toEqual({ count: 3, minutes: 360, repeats: 2 });
    expect(titles).toEqual([
      { mediaItemId: 'a', minutes: 240, count: 2, isRepeat: false, atOnceCount: 0 },
      { mediaItemId: 'b', minutes: 120, count: 1, isRepeat: true, atOnceCount: 0 },
    ]);
  });

  it('ranks what is watched again most often, by year and for all time', () => {
    const again = (mediaItemId: string, day: string, isDateKnown = true): TitleRewatch => ({
      mediaItemId,
      day,
      isDateKnown,
    });
    const history = historyOf(
      [movie('a', '2026-12-02')],
      [
        again('a', '2026-01-01'),
        again('b', '2026-02-01'),
        again('b', '2026-03-01'),
        again('c', '2025-02-01'),
        again('c', '2026-02-01', false),
        again('c', '2025-03-01'),
        again('d', '2026-02-01'),
      ],
    );

    expect(buildWatchStats(history, { mode: 'year' }, TODAY).mostRewatched).toEqual([
      { mediaItemId: 'b', times: 2 },
      { mediaItemId: 'd', times: 1 },
      { mediaItemId: 'a', times: 1 },
    ]);
    expect(buildWatchStats(history, { mode: 'all' }, TODAY).mostRewatched).toEqual([
      { mediaItemId: 'c', times: 3 },
      { mediaItemId: 'b', times: 2 },
      { mediaItemId: 'd', times: 1 },
    ]);
    expect(buildWatchStats(history, { mode: 'month' }, TODAY).mostRewatched).toEqual([]);
  });

  it('shows five titles for a year and all of them for a month', () => {
    const history = historyOf(
      Array.from({ length: 8 }, (_, index) => movie(`movie-${index}`, '2026-12-02')),
    );

    expect(buildWatchStats(history, { mode: 'year' }, TODAY).titles).toHaveLength(5);
    expect(buildWatchStats(history, { mode: 'month' }, TODAY).titles).toHaveLength(8);
  });
});
