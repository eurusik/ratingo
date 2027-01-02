'use client';

import { useSyncExternalStore } from 'react';
import type { FixField } from '@/shared/api';
import { STILL_FIELD, trimmedText, type FixPlace } from './fix-target';

export interface PublishedValue {
  value: string | null;
  replaced: ReadonlySet<string | null>;
}

export type PublishedValues = ReadonlyMap<string, PublishedValue>;

const NOTHING_PUBLISHED: PublishedValues = new Map();

let published: PublishedValues = NOTHING_PUBLISHED;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const readPublished = () => published;
const readOnServer = () => NOTHING_PUBLISHED;

function keyOf({ mediaItemId, episode, stillPath = '' }: FixPlace, field: FixField): string {
  const place = episode ? `${episode.seasonNumber}x${episode.episodeNumber}` : stillPath;
  return [mediaItemId, place, field].join('|');
}

export interface ValueReplacement {
  field: FixField;
  value: string | null;
  replaced: readonly (string | null)[];
}

export function rememberPublishedValues(
  place: FixPlace,
  replacements: readonly ValueReplacement[],
): void {
  const next = new Map(published);
  for (const { field, value, replaced } of replacements) {
    const key = keyOf(place, field);
    const shown = trimmedText(value);
    const outdated = new Set([
      ...(next.get(key)?.replaced ?? []),
      ...replaced.map((old) => trimmedText(old)),
    ]);
    outdated.delete(shown);
    next.set(key, { value: shown, replaced: outdated });
  }
  published = next;
  listeners.forEach((notify) => notify());
}

export function forgetPublishedValues(): void {
  published = NOTHING_PUBLISHED;
  listeners.forEach((notify) => notify());
}

export function usePublishedValues(): PublishedValues {
  return useSyncExternalStore(subscribe, readPublished, readOnServer);
}

export function publishedValueOf(
  values: PublishedValues,
  place: FixPlace,
  field: FixField,
): PublishedValue | undefined {
  return values.get(keyOf(place, field));
}

export function hasPublishedValues(values: PublishedValues, mediaItemId: string): boolean {
  return [...values.keys()].some((key) => key.startsWith(`${mediaItemId}|`));
}

export function publishedStillsOf(values: PublishedValues, mediaItemId: string): PublishedValue[] {
  return [...values]
    .filter(([key]) => key.startsWith(`${mediaItemId}|`) && key.endsWith(`|${STILL_FIELD}`))
    .map(([, entry]) => entry);
}

export function usePublishedValue(
  place: FixPlace,
  field: FixField,
  pageValue: string | null | undefined,
): string | undefined {
  const entry = publishedValueOf(usePublishedValues(), place, field);
  if (!entry?.replaced.has(trimmedText(pageValue))) return pageValue ?? undefined;
  return entry.value ?? undefined;
}
