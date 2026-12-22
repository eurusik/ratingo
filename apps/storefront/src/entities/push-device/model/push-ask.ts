import { useSyncExternalStore } from 'react';
import { canAskAboutPush } from './push-silence';

export type PushAskTopic = 'reply' | 'new_episode' | 'release' | 'premiere';

export interface PushAsk {
  topic: PushAskTopic;
  done: string;
  pathname: string;
}

let current: PushAsk | null = null;
const listeners = new Set<() => void>();

function write(next: PushAsk | null): void {
  if (next === current) return;
  current = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const readAsk = () => current;
const readServerAsk = () => null;

export function askAboutPush(topic: PushAskTopic, done: string): boolean {
  if (!canAskAboutPush()) return false;
  write({ topic, done, pathname: window.location.pathname });
  return true;
}

export function closePushAsk(): void {
  write(null);
}

export function usePushAsk(): PushAsk | null {
  return useSyncExternalStore(subscribe, readAsk, readServerAsk);
}
