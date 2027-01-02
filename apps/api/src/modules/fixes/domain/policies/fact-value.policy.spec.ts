import * as fc from 'fast-check';

import { utcDateFromDayId } from '@/common/utils/date.util';

import { FixField, type FactFixField } from '../constants/fix.constants';
import { FixValueProblem, InvalidFixValueError } from '../errors/fix.errors';
import { toDay } from '../utils/air-day';

import { acceptFactValue, FACT_FIELDS } from './fix-field.registry';

const TODAY = '2027-01-01';
const {
  MEDIA_RELEASE_DATE: PREMIERE,
  MEDIA_THEATRICAL_RELEASE_DATE: IN_THEATERS,
  MEDIA_RUNTIME: RUNTIME,
  MEDIA_AGE_RATING: AGE,
} = FixField;

function problemOf(field: FactFixField, raw: string, today = TODAY): string {
  try {
    acceptFactValue(field, raw, today);
  } catch (error) {
    if (error instanceof InvalidFixValueError) return error.problem;
    throw error;
  }
  return 'accepted';
}

describe('acceptFactValue', () => {
  it.each([
    [PREMIERE, '2024-02-29', '2024-02-29'],
    [PREMIERE, ' 2026 ', '2026'],
    [PREMIERE, '1888-01-01', '1888-01-01'],
    [IN_THEATERS, '2037-01-01', '2037-01-01'],
    [RUNTIME, '0118', '118'],
    [RUNTIME, '999', '999'],
    [AGE, '16+', '16+'],
  ])('%s takes %p', (field, raw, value) => {
    expect(acceptFactValue(field, raw, TODAY)).toBe(value);
  });

  it.each([
    [PREMIERE, '2023-02-29', FixValueProblem.BAD_DATE],
    [PREMIERE, '12.03.2024', FixValueProblem.BAD_DATE],
    [PREMIERE, '2024-3-1', FixValueProblem.BAD_DATE],
    [PREMIERE, '', FixValueProblem.BAD_DATE],
    [PREMIERE, '1887-12-31', FixValueProblem.DATE_OUT_OF_RANGE],
    [PREMIERE, '1887', FixValueProblem.DATE_OUT_OF_RANGE],
    [PREMIERE, '2037-01-02', FixValueProblem.DATE_OUT_OF_RANGE],
    [PREMIERE, '2027', FixValueProblem.YEAR_NOT_PAST],
    [IN_THEATERS, '2024', FixValueProblem.BAD_DATE],
    [RUNTIME, '0', FixValueProblem.BAD_NUMBER],
    [RUNTIME, '1000', FixValueProblem.BAD_NUMBER],
    [RUNTIME, '118 хв', FixValueProblem.BAD_NUMBER],
    [RUNTIME, '-5', FixValueProblem.BAD_NUMBER],
    [AGE, 'PG-13', FixValueProblem.BAD_CHOICE],
    [AGE, '16', FixValueProblem.BAD_CHOICE],
  ])('%s refuses %p as %s', (field, raw, problem) => {
    expect(problemOf(field, raw)).toBe(problem);
  });

  it('returns every field to the source with null', () => {
    for (const field of Object.keys(FACT_FIELDS) as FactFixField[]) {
      expect(acceptFactValue(field, null, TODAY)).toBeNull();
    }
  });

  it('takes every real day of the allowed years as it is', () => {
    const days = fc.date({
      min: utcDateFromDayId('18880101'),
      max: utcDateFromDayId('20370101'),
      noInvalidDate: true,
    });
    fc.assert(
      fc.property(days, (date) => {
        expect(acceptFactValue(PREMIERE, toDay(date), TODAY)).toBe(toDay(date));
      }),
    );
  });

  it('never fails with anything but a named problem', () => {
    const fields = fc.constantFrom(...(Object.keys(FACT_FIELDS) as FactFixField[]));
    const raw = fc.oneof(fc.string(), fc.stringMatching(/^\d{0,5}(-\d{0,3}){0,2}$/));
    fc.assert(
      fc.property(fields, raw, (field, text) => {
        expect(['accepted', ...Object.values(FixValueProblem)]).toContain(problemOf(field, text));
      }),
    );
  });

  it('keeps an accepted value when it is sent again', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 999 }), fc.nat(3), (minutes, zeros) => {
        const once = acceptFactValue(RUNTIME, `${'0'.repeat(zeros)}${minutes}`, TODAY);
        expect(once).toBe(String(minutes));
        expect(acceptFactValue(RUNTIME, once, TODAY)).toBe(once);
      }),
    );
  });

  it('counts ten years ahead also from a leap day', () => {
    expect(problemOf(PREMIERE, '2038-02-28', '2028-02-29')).toBe('accepted');
    expect(problemOf(PREMIERE, '2038-03-01', '2028-02-29')).toBe(FixValueProblem.DATE_OUT_OF_RANGE);
  });
});
