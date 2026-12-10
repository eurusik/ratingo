'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';

let openTmdbId: number | null = null;
const listeners = new Set<() => void>();
const triggerFocusers = new Map<number, () => void>();

function publish(tmdbId: number | null): void {
  openTmdbId = tmdbId;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function openFollowSettings(tmdbId: number): void {
  const focusTrigger = triggerFocusers.get(tmdbId);
  if (!focusTrigger) return;
  focusTrigger();
  publish(tmdbId);
}

function closeFollowSettings(tmdbId: number): void {
  if (openTmdbId === tmdbId) publish(null);
}

export function useFollowSettingsOpen(
  tmdbId: number,
  focusTrigger: () => void,
): [boolean, (isOpen: boolean) => void] {
  const isOpen = useSyncExternalStore(
    subscribe,
    () => openTmdbId === tmdbId,
    () => false,
  );
  const setOpen = useCallback(
    (next: boolean) => (next ? publish(tmdbId) : closeFollowSettings(tmdbId)),
    [tmdbId],
  );

  useEffect(() => {
    triggerFocusers.set(tmdbId, focusTrigger);
    return () => {
      if (triggerFocusers.get(tmdbId) === focusTrigger) triggerFocusers.delete(tmdbId);
      closeFollowSettings(tmdbId);
    };
  }, [tmdbId, focusTrigger]);

  return [isOpen, setOpen];
}
