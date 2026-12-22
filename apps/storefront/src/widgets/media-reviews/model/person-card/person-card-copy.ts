import type { UserCard } from '@/shared/api';
import { interpolate, type Dictionary, type Locale } from '@/shared/i18n';

export function joinedSince(joinedAt: string, locale: Locale, dict: Dictionary): string {
  const parts = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).formatToParts(Date.parse(joinedAt));
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  return interpolate(dict.reviews.person.since, { month: read('month'), year: read('year') });
}

export function progressHereText(
  progress: UserCard['progressHere'],
  dict: Dictionary,
): string | null {
  const copy = dict.reviews.person.here;
  if (!progress) return null;
  if (progress.kind === 'movie') return progress.finished ? copy.movieDone : null;
  if (progress.finished) return copy.showDone;
  if (progress.season === null || progress.episode === null) return null;
  return interpolate(copy.episode, { season: progress.season, episode: progress.episode });
}

const HUE_STEP = 37;

export function bannerHue(name: string): number {
  return [...name].reduce(
    (hue, letter) => (hue + (letter.codePointAt(0) ?? 0) * HUE_STEP) % 360,
    0,
  );
}
