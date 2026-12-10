import type { Dictionary, Locale } from '@/shared/i18n';
import { capitalizeFirst } from '@/shared/lib';

type CreditsDictionary = Dictionary['credits'];

export interface CreditLabels {
  copy: CreditsDictionary;
  locale: Locale;
}

function humanizeCode(code: string, locale: Locale): string {
  return capitalizeFirst(code.replaceAll('_', ' ').trim(), locale);
}

function labelOf(labels: Record<string, string>, code: string, locale: Locale): string {
  return Object.hasOwn(labels, code) ? labels[code] : humanizeCode(code, locale);
}

export function jobLabel(code: string, { copy, locale }: CreditLabels): string {
  return labelOf(copy.jobs, code, locale);
}

export function departmentLabel(code: string, { copy, locale }: CreditLabels): string {
  return labelOf(copy.departments, code, locale);
}

export function lowercaseFirst(text: string, locale: Locale): string {
  const [first = '', second = ''] = text;
  const isAcronym = second !== '' && second === second.toLocaleUpperCase(locale);
  return isAcronym ? text : first.toLocaleLowerCase(locale) + text.slice(first.length);
}

export function joinJobLabels(codes: readonly string[], labels: CreditLabels): string {
  const names = [...new Set(codes.map((code) => jobLabel(code, labels)))];
  return names
    .map((name, index) => (index === 0 ? name : lowercaseFirst(name, labels.locale)))
    .join(', ');
}
