import { formatReleaseBadge, type ReleaseNote } from '@/entities/media';
import type { FollowedPerson, FollowedUpcomingTitle, MediaType } from '@/shared/api';
import { personRoute } from '@/shared/config';
import { interpolate, type Dictionary, type Locale } from '@/shared/i18n';

export interface PersonRow {
  key: number;
  href: string;
  name: string;
  photoUrl?: string;
  identity: string;
  next?: string;
  progress: { value: number; max: number; label: string };
}

export interface UpcomingTile {
  key: string;
  media: { title: string; type: MediaType; slug: string | null };
  saveMedia?: { mediaItemId: string; title: string; type: MediaType; slug: string };
  posterUrl?: string;
  date?: string;
  note?: ReleaseNote;
}

function nextLine(
  next: FollowedPerson['nextUpcoming'],
  dict: Dictionary,
  locale: Locale,
): string | undefined {
  if (!next) return undefined;
  if (!next.releaseDate) return interpolate(dict.myPeople.nextUndated, { title: next.title });
  return interpolate(dict.myPeople.next, {
    title: next.title,
    date: formatReleaseBadge(locale, next.releaseDate),
  });
}

function progressLine(person: FollowedPerson, dict: Dictionary) {
  const { mainGroup, mainGroupProgress } = person;
  if (mainGroup && mainGroupProgress) {
    const { seen, total } = mainGroupProgress;
    const group = dict.person.groups[mainGroup];
    return { seen, total, text: interpolate(dict.myPeople.seenInGroup, { group, seen, total }) };
  }
  const { seen, total } = person.progress;
  return { seen, total, text: interpolate(dict.myPeople.seen, { seen, total }) };
}

export function toPersonRow(person: FollowedPerson, dict: Dictionary, locale: Locale): PersonRow {
  const { seen, total, text } = progressLine(person, dict);
  return {
    key: person.tmdbId,
    href: personRoute(person.tmdbId, person.slug),
    name: person.name,
    photoUrl: person.profile?.small,
    identity: text,
    next: nextLine(person.nextUpcoming, dict, locale),
    progress: { value: seen, max: total, label: dict.myPeople.seenLabel },
  };
}

export function toUpcomingTile(title: FollowedUpcomingTitle): UpcomingTile {
  const names = title.people.map((person) => person.name).join(', ');
  const { media } = title;
  return {
    key: `${title.mediaType}:${title.tmdbId}`,
    media: { title: title.title, type: title.mediaType, slug: media?.slug ?? null },
    saveMedia: media
      ? { mediaItemId: media.id, title: title.title, type: title.mediaType, slug: media.slug }
      : undefined,
    posterUrl: title.poster?.small,
    date: title.releaseDate ?? undefined,
    note: names ? { text: names, tone: 'muted' } : undefined,
  };
}
