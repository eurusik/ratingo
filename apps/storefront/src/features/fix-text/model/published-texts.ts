'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { announcedTitle, type Season } from '@/entities/episode';
import type { FixField } from '@/shared/api';
import { trimmedText, type FixPlace } from './fix-target';

interface PublishedText {
  text: string | null;
  replaced: ReadonlySet<string | null>;
}

type PublishedTexts = ReadonlyMap<string, PublishedText>;

const NOTHING_PUBLISHED: PublishedTexts = new Map();

let published: PublishedTexts = NOTHING_PUBLISHED;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const readPublished = () => published;
const readOnServer = () => NOTHING_PUBLISHED;

function keyOf({ mediaItemId, episode }: FixPlace, field: FixField): string {
  const place = episode ? `${episode.seasonNumber}x${episode.episodeNumber}` : '';
  return [mediaItemId, place, field].join('|');
}

export interface TextReplacement {
  field: FixField;
  text: string | null;
  replaced: readonly (string | null)[];
}

export function rememberPublishedTexts(
  place: FixPlace,
  replacements: readonly TextReplacement[],
): void {
  const next = new Map(published);
  for (const { field, text, replaced } of replacements) {
    const key = keyOf(place, field);
    const shown = trimmedText(text);
    const outdated = new Set([
      ...(next.get(key)?.replaced ?? []),
      ...replaced.map((value) => trimmedText(value)),
    ]);
    outdated.delete(shown);
    next.set(key, { text: shown, replaced: outdated });
  }
  published = next;
  listeners.forEach((notify) => notify());
}

export function forgetPublishedTexts(): void {
  published = NOTHING_PUBLISHED;
  listeners.forEach((notify) => notify());
}

export function usePublishedText(
  place: FixPlace,
  field: FixField,
  pageText: string | null | undefined,
): string | undefined {
  const entry = useSyncExternalStore(subscribe, readPublished, readOnServer).get(
    keyOf(place, field),
  );
  if (!entry?.replaced.has(trimmedText(pageText))) return pageText ?? undefined;
  return entry.text ?? undefined;
}

function publishedEpisodeTitle(
  entry: PublishedText | undefined,
  pageTitle: string | undefined,
): string | undefined {
  const isPageOutdated =
    entry !== undefined &&
    [...entry.replaced].some((replaced) => announcedTitle(replaced) === pageTitle);
  return isPageOutdated ? announcedTitle(entry.text) : pageTitle;
}

function withPublishedTitles(
  texts: PublishedTexts,
  mediaItemId: string,
  seasons: Season[],
): Season[] {
  const hasOwnTitles = [...texts.keys()].some((key) => key.startsWith(`${mediaItemId}|`));
  if (!hasOwnTitles) return seasons;
  return seasons.map((season) => ({
    ...season,
    episodes: season.episodes.map((episode) => {
      const place = {
        mediaItemId,
        episode: { seasonNumber: episode.seasonNumber, episodeNumber: episode.number },
      };
      const title = publishedEpisodeTitle(texts.get(keyOf(place, 'episode.title')), episode.title);
      return title === episode.title ? episode : { ...episode, title };
    }),
  }));
}

export function useSeasonsWithPublishedTitles(
  mediaItemId: string,
  seasons: Season[] | undefined,
): Season[] | undefined {
  const texts = useSyncExternalStore(subscribe, readPublished, readOnServer);
  return useMemo(
    () => seasons && withPublishedTitles(texts, mediaItemId, seasons),
    [texts, mediaItemId, seasons],
  );
}
