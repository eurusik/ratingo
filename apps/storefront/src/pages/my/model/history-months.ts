import type { UserMediaState } from '@/shared/api';
import { titleOf, type LibraryTitle } from './library-title';
import { searchableText } from '@/shared/lib';

export interface HistoryRow {
  title: LibraryTitle;
  searchText: string;
  rating: number | null;
  watchedAt: string;
}

export interface HistoryDay {
  key: string;
  rows: HistoryRow[];
  movies: number;
  shows: number;
}

export interface HistoryMonth {
  key: string;
  rows: HistoryRow[];
  days: HistoryDay[];
}

export function toHistoryRows(items: readonly UserMediaState[]): HistoryRow[] {
  return items.flatMap((item) =>
    item.mediaSummary
      ? [
          {
            title: titleOf(item.mediaItemId, item.mediaSummary),
            searchText: searchableText(item.mediaSummary.title),
            rating: item.rating,
            watchedAt: item.updatedAt,
          },
        ]
      : [],
  );
}

export function matchesQuery(row: HistoryRow, query: string): boolean {
  const needle = searchableText(query.trim());
  return needle === '' || row.searchText.includes(needle);
}

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

function monthKey(isoDate: string): string {
  const date = new Date(isoDate);
  return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}`;
}

export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
}

interface RowGroup {
  key: string;
  rows: HistoryRow[];
}

function groupConsecutive(
  rows: readonly HistoryRow[],
  keyOf: (row: HistoryRow) => string,
): RowGroup[] {
  const groups: RowGroup[] = [];
  for (const row of rows) {
    const key = keyOf(row);
    const last = groups.at(-1);
    if (last?.key === key) last.rows.push(row);
    else groups.push({ key, rows: [row] });
  }
  return groups;
}

function countOfType(rows: readonly HistoryRow[], type: HistoryRow['title']['type']): number {
  return rows.filter((row) => row.title.type === type).length;
}

export function groupByDay(rows: readonly HistoryRow[]): HistoryDay[] {
  return groupConsecutive(rows, (row) => dayKey(new Date(row.watchedAt))).map((day) => ({
    ...day,
    movies: countOfType(day.rows, 'movie'),
    shows: countOfType(day.rows, 'show'),
  }));
}

export function groupByMonth(rows: readonly HistoryRow[]): HistoryMonth[] {
  return groupConsecutive(rows, (row) => monthKey(row.watchedAt)).map((month) => ({
    ...month,
    days: groupByDay(month.rows),
  }));
}
