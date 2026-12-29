'use client';

import { useSyncExternalStore } from 'react';
import type { PendingWelcome } from '@/entities/team-role';

export type WelcomeContent = { kind: 'greeting'; grantedBy: string | null } | { kind: 'help' };

interface WelcomeDialogState {
  content: WelcomeContent | null;
  isOpen: boolean;
}

const CLOSED: WelcomeDialogState = { content: null, isOpen: false };

let state = CLOSED;
const listeners = new Set<() => void>();

function publish(next: WelcomeDialogState): void {
  state = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const readState = () => state;
const readServerState = () => CLOSED;

export function openModeratorHelp(): void {
  publish({ content: { kind: 'help' }, isOpen: true });
}

export function greetModerator({ grantedBy }: PendingWelcome): void {
  publish({ content: { kind: 'greeting', grantedBy }, isOpen: true });
}

export function closeWelcomeDialog(): void {
  publish({ ...state, isOpen: false });
}

export function useWelcomeDialog(): WelcomeDialogState {
  return useSyncExternalStore(subscribe, readState, readServerState);
}
