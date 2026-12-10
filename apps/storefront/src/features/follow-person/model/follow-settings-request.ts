'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';

let openTmdbId: number | null = null;
const listeners = new Set<() => void>();

function publish(tmdbId: number | null): void {
  openTmdbId = tmdbId;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function openFollowSettings(tmdbId: number): void {
  publish(tmdbId);
}

function closeFollowSettings(tmdbId: number): void {
  if (openTmdbId === tmdbId) publish(null);
}

export function useFollowSettingsOpen(tmdbId: number): [boolean, (isOpen: boolean) => void] {
  const isOpen = useSyncExternalStore(
    subscribe,
    () => openTmdbId === tmdbId,
    () => false,
  );
  const setOpen = useCallback(
    (next: boolean) => (next ? openFollowSettings(tmdbId) : closeFollowSettings(tmdbId)),
    [tmdbId],
  );

  useEffect(() => () => closeFollowSettings(tmdbId), [tmdbId]);

  return [isOpen, setOpen];
}
