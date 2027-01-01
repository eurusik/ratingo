import { detailText, fixableValueIn, isYearOnly } from '@/entities/fix';
import type { InputProblem, FixInput } from '@/features/fix-text';
import type { DetailFixField, FixContext, MediaType } from '@/shared/api';
import type { Dictionary, Locale } from '@/shared/i18n';
import { formatRuntime } from '../details-format';

export type FactDateField = Extract<
  DetailFixField,
  'media.releaseDate' | 'media.theatricalReleaseDate' | 'media.digitalReleaseDate'
>;

const FACT_FIELDS: Readonly<Record<MediaType, readonly DetailFixField[]>> = {
  movie: [
    'media.releaseDate',
    'media.theatricalReleaseDate',
    'media.digitalReleaseDate',
    'media.runtime',
    'media.ageRating',
    'media.tagline',
  ],
  show: ['media.releaseDate', 'media.ageRating', 'media.tagline'],
};

const SUMMARY_FIELDS = ['media.releaseDate', 'media.runtime', 'media.ageRating'] as const;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const MINUTES = /^[1-9]\d{0,2}$/;
const YEAR_LENGTH = 4;

export function factFieldsOf(type: MediaType): readonly DetailFixField[] {
  return FACT_FIELDS[type];
}

export function isIsoDay(value: string): boolean {
  return ISO_DAY.test(value);
}

export function yearOf(value: string | null): string {
  return value?.slice(0, YEAR_LENGTH) ?? '';
}

export function isFutureDay(value: string, now: number): boolean {
  return isIsoDay(value) && Number.isFinite(now) && Date.parse(value) > now;
}

export function minutesIn(value: string): number | null {
  const minutes = value.trim();
  return MINUTES.test(minutes) ? Number(minutes) : null;
}

export function findFactProblem({ field, value }: FixInput): InputProblem | null {
  const written = value.trim();
  if (!written) return null;
  if (field === 'media.releaseDate' && !isIsoDay(written) && !isYearOnly(written)) {
    return 'bad_year';
  }
  return field === 'media.runtime' && minutesIn(written) === null ? 'bad_number' : null;
}

export function factsSummary(context: FixContext, dict: Dictionary, locale: Locale): string | null {
  const shown = SUMMARY_FIELDS.flatMap((field) => {
    const value = fixableValueIn(context, field)?.text;
    if (!value) return [];
    const minutes = field === 'media.runtime' ? minutesIn(value) : null;
    return [
      minutes === null
        ? detailText(field, value, dict.fixFacts, locale)
        : formatRuntime(minutes, dict.details),
    ];
  });
  return shown.join(', ') || null;
}
