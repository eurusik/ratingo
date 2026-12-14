import { SERVICE_TIME_ZONE } from '@/shared/config';

const serviceYear = new Intl.DateTimeFormat('en-CA', {
  timeZone: SERVICE_TIME_ZONE,
  year: 'numeric',
});
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(locale: string, withYear: boolean): Intl.DateTimeFormat {
  const key = `${locale}:${withYear}`;
  const known = formatters.get(key);
  if (known) return known;
  const formatter = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: SERVICE_TIME_ZONE,
  });
  formatters.set(key, formatter);
  return formatter;
}

export function watchedOnDate(watchedAt: string, locale: string, now: number): string | undefined {
  const time = Date.parse(watchedAt);
  if (!Number.isFinite(time)) return undefined;
  const withYear = serviceYear.format(time) !== serviceYear.format(now);
  return formatterFor(locale, withYear).format(time);
}
