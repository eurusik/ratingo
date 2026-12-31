'use client';

import { useSyncExternalStore } from 'react';

type ShowProgress = () => void;

const running = new Map<string, ShowProgress>();
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function beginRefresh(mediaItemId: string, showProgress: ShowProgress): void {
  running.set(mediaItemId, showProgress);
  notify();
}

export function endRefresh(mediaItemId: string): void {
  running.delete(mediaItemId);
  notify();
}

export function progressOf(mediaItemId: string): ShowProgress | undefined {
  return running.get(mediaItemId);
}

export function useIsRefreshing(mediaItemId: string): boolean {
  return useSyncExternalStore(
    subscribe,
    () => running.has(mediaItemId),
    () => false,
  );
}
