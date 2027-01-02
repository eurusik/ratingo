import type { DetailFixField } from '@/shared/api';

const DATE_PART = '[data-type]:not([data-type="literal"])';
const EMPTY_DATE_PART = '[data-type][data-placeholder]';
const DATE_FIELD = '[data-fact-date]';

export function isPartlyWritten(dateField: Element): boolean {
  const emptyCount = dateField.querySelectorAll(EMPTY_DATE_PART).length;
  return emptyCount > 0 && emptyCount < dateField.querySelectorAll(DATE_PART).length;
}

export function partlyWrittenDates(
  form: HTMLFormElement,
): Partial<Record<DetailFixField, 'incomplete'>> {
  const dates = [...form.querySelectorAll<HTMLElement>(DATE_FIELD)].filter(isPartlyWritten);
  return Object.fromEntries(
    dates.map(({ dataset }) => [dataset.factDate, 'incomplete'] as const),
  ) as Partial<Record<DetailFixField, 'incomplete'>>;
}
