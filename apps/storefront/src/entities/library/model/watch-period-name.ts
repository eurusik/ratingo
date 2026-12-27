import { interpolate } from '@/shared/i18n';

const YEAR_LENGTH = 'YYYY'.length;
const MONTH_START = 'YYYY-'.length;

interface PeriodNameTexts {
  inMonth: Record<string, string>;
  inMonthOfYear: string;
  inYear: string;
}

export function inWatchPeriod(key: string, now: number, texts: PeriodNameTexts): string {
  const year = key.slice(0, YEAR_LENGTH);
  if (year === key) return interpolate(texts.inYear, { year });
  const month = texts.inMonth[`m${key.slice(MONTH_START)}`];
  return year === String(new Date(now).getFullYear())
    ? month
    : interpolate(texts.inMonthOfYear, { month, year });
}
