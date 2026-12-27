import fc from 'fast-check';
import type { ViewingHistoryItem } from '@/shared/api';
import { groupByDay, groupByMonth, toHistoryRows } from './history-months';

function watched(
  id: string,
  title: string,
  watchedAt: string,
  type: 'movie' | 'show' = 'movie',
  number = 1,
): ViewingHistoryItem {
  return {
    viewing: { id: `${id}-${number}`, number, watchedAt, dateKnown: true },
    mediaItemId: id,
    state: 'completed',
    rating: null,
    mediaSummary: { id, type, title, slug: id, poster: null },
  };
}

describe('history months', () => {
  it('groups consecutive titles by the month they were watched', () => {
    const rows = toHistoryRows([
      watched('a', 'Конклав', '2026-11-12T10:00:00Z'),
      watched('b', 'Анора', '2026-11-03T10:00:00Z'),
      watched('c', 'Субстанція', '2026-10-28T10:00:00Z'),
    ]);
    expect(groupByMonth(rows).map((month) => [month.key, month.rows.length])).toEqual([
      ['2026-11', 2],
      ['2026-10', 1],
    ]);
  });

  it('keeps every row exactly once', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.date({
            min: new Date('2020-01-01'),
            max: new Date('2030-01-01'),
            noInvalidDate: true,
          }),
        ),
        (dates) => {
          const rows = toHistoryRows(
            dates.map((date, index) => watched(String(index), 'x', date.toISOString())),
          );
          expect(groupByMonth(rows).flatMap((month) => month.rows)).toEqual(rows);
        },
      ),
    );
  });

  it('splits a month into the days titles were watched, counting movies and shows', () => {
    const rows = toHistoryRows([
      watched('a', 'Конклав', '2026-12-01T18:00:00'),
      watched('b', 'Ведмідь', '2026-12-01T09:00:00', 'show'),
      watched('c', 'Фолаут', '2026-12-01T08:00:00', 'show'),
      watched('d', 'Анора', '2026-11-28T21:00:00'),
    ]);
    expect(
      groupByMonth(rows).map((month) =>
        month.days.map((day) => [day.key, day.rows.length, day.movies, day.shows]),
      ),
    ).toEqual([[['2026-12-01', 3, 1, 2]], [['2026-11-28', 1, 1, 0]]]);
  });

  it('keeps each viewing of a title apart but counts the title once a day', () => {
    const rows = toHistoryRows([
      watched('a', 'Матриця', '2026-12-01T21:00:00', 'movie', 3),
      watched('a', 'Матриця', '2026-12-01T09:00:00', 'movie', 2),
      watched('a', 'Матриця', '2025-01-05T20:00:00'),
    ]);

    expect(rows.map((row) => [row.viewingId, row.viewingNumber])).toEqual([
      ['a-3', 3],
      ['a-2', 2],
      ['a-1', 1],
    ]);
    expect(groupByDay(rows).map((day) => [day.rows.length, day.movies])).toEqual([
      [2, 1],
      [1, 1],
    ]);
  });

  it('keeps every row of a month in exactly one of its days, all on the same date', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            date: fc.date({
              min: new Date('2020-01-01'),
              max: new Date('2030-01-01'),
              noInvalidDate: true,
            }),
            isShow: fc.boolean(),
          }),
        ),
        (entries) => {
          const rows = toHistoryRows(
            entries.map(({ date, isShow }, index) =>
              watched(String(index), 'x', date.toISOString(), isShow ? 'show' : 'movie'),
            ),
          );
          for (const month of groupByMonth(rows)) {
            expect(month.days.flatMap((day) => day.rows)).toEqual(month.rows);
          }
          for (const day of groupByDay(rows)) {
            expect(day.movies + day.shows).toBe(day.rows.length);
            const dates = new Set(day.rows.map((row) => new Date(row.watchedAt).toDateString()));
            expect(dates.size).toBe(1);
          }
        },
      ),
    );
  });
});
