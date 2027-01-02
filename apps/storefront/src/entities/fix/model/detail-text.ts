import type { DetailFixField, MediaType } from '@/shared/api';
import { interpolate, type Dictionary, type Locale } from '@/shared/i18n';
import { formatCalendarDate } from '@/shared/lib';
import { detailNameOf } from './fix-target';

const YEAR = /^\d{4}$/;

type DetailsCopy = Dictionary['fixFacts'];

export function isYearOnly(value: string): boolean {
  return YEAR.test(value);
}

export function detailLabel(
  field: DetailFixField,
  type: MediaType,
  { fields }: DetailsCopy,
): string {
  const name = detailNameOf(field);
  return name === 'releaseDate' && type === 'show' ? fields.premiere : fields[name];
}

export function detailInputLabel(
  field: DetailFixField,
  type: MediaType,
  copy: DetailsCopy,
): string {
  return detailNameOf(field) === 'runtime' ? copy.runtimeInput : detailLabel(field, type, copy);
}

export function detailText(
  field: DetailFixField,
  value: string,
  { minutes }: DetailsCopy,
  locale: Locale,
): string {
  switch (detailNameOf(field)) {
    case 'releaseDate':
    case 'theatricalReleaseDate':
    case 'digitalReleaseDate':
      return isYearOnly(value) ? value : (formatCalendarDate(value, locale) ?? value);
    case 'runtime':
      return interpolate(minutes, { count: value });
    case 'ageRating':
    case 'tagline':
      return value;
  }
}
