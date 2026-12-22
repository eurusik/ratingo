import { useSyncExternalStore } from 'react';
import type { InstallGap } from './push-support';

export type PushState =
  | { status: 'unknown' }
  | { status: 'unavailable' }
  | { status: 'needs-install'; gap: InstallGap }
  | { status: 'off'; isLost: boolean }
  | { status: 'turning-on' }
  | { status: 'on' }
  | { status: 'blocked' };

const UNKNOWN: PushState = { status: 'unknown' };

let current: PushState = UNKNOWN;
const listeners = new Set<() => void>();

export const pushState = {
  read: (): PushState => current,
  write(next: PushState): void {
    current = next;
    listeners.forEach((listener) => listener());
  },
  forget(): void {
    pushState.write(UNKNOWN);
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

const readServerState = () => UNKNOWN;

export function usePushState(): PushState {
  return useSyncExternalStore(pushState.subscribe, pushState.read, readServerState);
}
