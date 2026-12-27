import type { ViewingHistoryItem } from '@/shared/api';
import { localDayKey, localMonthKey } from '@/shared/lib';
import { titleOf, type LibraryTitle } from './library-title';

export interface HistoryRow {
  viewingId: string;
  viewingNumber: number;
  title: LibraryTitle;
  rating: number | null;
  watchedAt: string;
  isDateKnown: boolean;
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

export function toHistoryRows(items: readonly ViewingHistoryItem[]): HistoryRow[] {
  return items.map(({ viewing, mediaItemId, mediaSummary, rating }) => ({
    viewingId: viewing.id,
    viewingNumber: viewing.number,
    title: titleOf(mediaItemId, mediaSummary),
    rating,
    watchedAt: viewing.watchedAt,
    isDateKnown: viewing.dateKnown,
  }));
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
  const titles = rows.filter((row) => row.title.type === type).map((row) => row.title.mediaItemId);
  return new Set(titles).size;
}

export function groupByDay(rows: readonly HistoryRow[]): HistoryDay[] {
  return groupConsecutive(rows, (row) => localDayKey(new Date(row.watchedAt))).map((day) => ({
    ...day,
    movies: countOfType(day.rows, 'movie'),
    shows: countOfType(day.rows, 'show'),
  }));
}

export function groupByMonth(rows: readonly HistoryRow[]): HistoryMonth[] {
  return groupConsecutive(rows, (row) => localMonthKey(new Date(row.watchedAt))).map((month) => ({
    ...month,
    days: groupByDay(month.rows),
  }));
}
