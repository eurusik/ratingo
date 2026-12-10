import { SERVICE_TIME_ZONE } from '@/shared/config';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

const serviceDay = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: SERVICE_TIME_ZONE,
});

interface CalendarDay {
  year: number;
  month: number;
  day: number;
}

function calendarDay(isoDate: string | null | undefined): CalendarDay | undefined {
  const match = isoDate ? ISO_DATE.exec(isoDate) : null;
  if (!match) return undefined;
  const [, year, month, day] = match.map(Number);
  return { year, month, day };
}

export function serviceToday(now: Date): string {
  return serviceDay.format(now);
}

export function ageOn(birthday: string | null, today: string): number | undefined {
  const born = calendarDay(birthday);
  const current = calendarDay(today);
  if (!born || !current) return undefined;
  const hadBirthday =
    current.month > born.month || (current.month === born.month && current.day >= born.day);
  const age = current.year - born.year - (hadBirthday ? 0 : 1);
  return age >= 0 ? age : undefined;
}

export function lifespanOf(birthday: string | null, deathday: string | null): string | undefined {
  const died = calendarDay(deathday);
  if (!died) return undefined;
  const born = calendarDay(birthday);
  return `${born?.year ?? '?'}–${died.year}`;
}

export function formatBirthDate(locale: string, birthday: string): string {
  const day = calendarDay(birthday);
  if (!day) return '';
  const date = new Date(0);
  date.setUTCFullYear(day.year, day.month - 1, day.day);
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}
