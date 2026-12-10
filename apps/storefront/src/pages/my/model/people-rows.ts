import { formatReleaseBadge, type ReleaseNote } from '@/entities/media';
import type { CreditGroup, FollowedPerson, FollowedUpcomingTitle, MediaType } from '@/shared/api';
import { personRoute } from '@/shared/config';
import { interpolate, type Dictionary, type Locale } from '@/shared/i18n';

type GroupProgress = FollowedPerson['progress'];

export type FollowedPersonWithMainGroup = FollowedPerson & {
  mainGroup?: CreditGroup | null;
  mainGroupProgress?: GroupProgress | null;
};

export type UpcomingTitleWithMedia = FollowedUpcomingTitle & {
  media?: { id: string; slug: string } | null;
};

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

function progressLine(person: FollowedPersonWithMainGroup, dict: Dictionary) {
  const { mainGroup, mainGroupProgress } = person;
  if (mainGroup && mainGroupProgress) {
    const { seen, total } = mainGroupProgress;
    const group = dict.person.groups[mainGroup];
    return { seen, total, text: interpolate(dict.myPeople.seenInGroup, { group, seen, total }) };
  }
  const { seen, total } = person.progress;
  return { seen, total, text: interpolate(dict.myPeople.seen, { seen, total }) };
}

export function toPersonRow(
  person: FollowedPersonWithMainGroup,
  dict: Dictionary,
  locale: Locale,
): PersonRow {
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

export function toUpcomingTile(title: UpcomingTitleWithMedia): UpcomingTile {
  const names = title.people.map((person) => person.name).join(', ');
  const catalog = title.media ?? null;
  return {
    key: `${title.mediaType}:${title.tmdbId}`,
    media: { title: title.title, type: title.mediaType, slug: catalog?.slug ?? title.slug },
    saveMedia: catalog
      ? { mediaItemId: catalog.id, title: title.title, type: title.mediaType, slug: catalog.slug }
      : undefined,
    posterUrl: title.poster?.small,
    date: title.releaseDate ?? undefined,
    note: names ? { text: names, tone: 'muted' } : undefined,
  };
}
