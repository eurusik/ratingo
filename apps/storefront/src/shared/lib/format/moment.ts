import type { Locale } from '@/shared/i18n';
import { daysFromToday } from './days-from-today';

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

function clock(at: number, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(at);
}

function calendarDate(at: number, now: number, locale: Locale): string {
  const isThisYear = new Date(at).getFullYear() === new Date(now).getFullYear();
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    ...(isThisYear ? {} : { year: 'numeric' }),
  }).format(at);
}

export function formatMoment(date: string, now: number, locale: Locale): string {
  const at = Date.parse(date);
  if (Number.isNaN(at) || !Number.isFinite(now)) return '';

  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const age = Math.max(0, now - at);
  if (age < HOUR_MS) {
    return relative.format(-Math.max(1, Math.floor(age / MINUTE_MS)), 'minute');
  }
  const days = daysFromToday(date, now);
  if (days < -1) return calendarDate(at, now, locale);
  return `${relative.format(days, 'day')}, ${clock(at, locale)}`;
}
