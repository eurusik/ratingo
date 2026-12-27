import { localDayKey } from '@/shared/lib';

const NOON = 12;

export function viewingDay(watchedAt: string): string {
  return localDayKey(new Date(watchedAt));
}

export function timeOnDay(day: string, now: number): string {
  if (day === localDayKey(new Date(now))) return new Date(now).toISOString();
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date, NOON).toISOString();
}
