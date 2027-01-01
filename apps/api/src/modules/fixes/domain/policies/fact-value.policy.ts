import { daysInCalendarMonth } from '@/common/utils/date.util';
import { AGE_RATINGS } from '@/modules/shared/contracts';

import { FixValueProblem, type FixValueProblemType } from '../errors/fix.errors';

const FIRST_FILM_YEAR = 1888;
const PLANNED_YEARS_AHEAD = 10;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const YEAR = /^\d{4}$/;
const MINUTES = /^[1-9]\d{0,2}$/;
const YEAR_LENGTH = 4;
const MONTHS_IN_YEAR = 12;

export type FactCheck = (value: string, today: string) => FixValueProblemType | null;

export function isYearOnly(value: string): boolean {
  return YEAR.test(value);
}

export const checkDay: FactCheck = (value, today) => {
  if (!DAY.test(value) || !isCalendarDay(value)) return FixValueProblem.BAD_DATE;
  const isTooEarly = value < `${FIRST_FILM_YEAR}-01-01`;
  const isTooLate = value > `${readYear(today) + PLANNED_YEARS_AHEAD}${today.slice(YEAR_LENGTH)}`;
  return isTooEarly || isTooLate ? FixValueProblem.DATE_OUT_OF_RANGE : null;
};

export const checkDayOrYear: FactCheck = (value, today) => {
  if (!isYearOnly(value)) return checkDay(value, today);
  const year = readYear(value);
  if (year < FIRST_FILM_YEAR) return FixValueProblem.DATE_OUT_OF_RANGE;
  return year < readYear(today) ? null : FixValueProblem.YEAR_NOT_PAST;
};

export const checkMinutes: FactCheck = (value) =>
  MINUTES.test(value) ? null : FixValueProblem.BAD_NUMBER;

export const checkAgeRating: FactCheck = (value) =>
  AGE_RATINGS.some((rating) => rating === value) ? null : FixValueProblem.BAD_CHOICE;

export function cleanMinutes(raw: string): string {
  return raw.trim().replace(/^0+(?=\d)/, '');
}

function readYear(value: string): number {
  return Number(value.slice(0, YEAR_LENGTH));
}

function isCalendarDay(value: string): boolean {
  const [year, month, day] = value.split('-').map(Number);
  const isRealMonth = month >= 1 && month <= MONTHS_IN_YEAR;
  return isRealMonth && day >= 1 && day <= daysInCalendarMonth(year, month);
}
