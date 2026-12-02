import type { Dictionary, Locale } from '@/shared/i18n';
import { dayKey } from './history-months';

export interface DayHeading {
  label: string;
  date: string;
}

export function capitalize(text: string, locale: Locale): string {
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

function daysBefore(now: number, days: number): Date {
  const date = new Date(now);
  date.setDate(date.getDate() - days);
  return date;
}

function relativeDayName(key: string, now: number, dict: Dictionary): string | undefined {
  if (key === dayKey(daysBefore(now, 0))) return dict.my.history.today;
  if (key === dayKey(daysBefore(now, 1))) return dict.my.history.yesterday;
  return undefined;
}

export function dayHeading(key: string, now: number, locale: Locale, dict: Dictionary): DayHeading {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  const shortDate: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'short',
    ...(year === new Date(now).getFullYear() ? {} : { year: 'numeric' }),
  };
  const relative = relativeDayName(key, now, dict);
  if (relative) {
    return {
      label: relative,
      date: new Intl.DateTimeFormat(locale, { weekday: 'short', ...shortDate }).format(date),
    };
  }
  return {
    label: capitalize(new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(date), locale),
    date: new Intl.DateTimeFormat(locale, shortDate).format(date),
  };
}
