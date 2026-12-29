import type { TeamCandidate } from '@/shared/api';
import { formatCount, interpolate, type Dictionary, type Locale } from '@/shared/i18n';
import { daysFromToday } from '@/shared/lib';

const YOUNG_ACCOUNT_DAYS = 7;
const UKRAINIAN_YEAR_MARK = /\s*р\.$/;

function registrationDate(registeredAt: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' })
    .format(Date.parse(registeredAt))
    .replace(UKRAINIAN_YEAR_MARK, '');
}

export function youngAccountAge(
  { registeredAt }: Pick<TeamCandidate, 'registeredAt'>,
  now: number,
  locale: Locale,
): string | undefined {
  const days = daysFromToday(registeredAt, now);
  if (!Number.isFinite(days) || days < -YOUNG_ACCOUNT_DAYS) return undefined;
  return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(Math.min(days, 0), 'day');
}

export function reviewsText(
  { reviewsCount }: Pick<TeamCandidate, 'reviewsCount'>,
  dict: Dictionary,
  locale: Locale,
): string {
  const copy = dict.appointModerator.person;
  return reviewsCount > 0 ? formatCount(reviewsCount, copy.reviews, locale) : copy.noReviews;
}

export function candidateDetails(
  candidate: TeamCandidate,
  dict: Dictionary,
  locale: Locale,
): string {
  const copy = dict.appointModerator.person;
  return interpolate(copy.details, {
    date: registrationDate(candidate.registeredAt, locale),
    reviews: reviewsText(candidate, dict, locale),
  });
}
