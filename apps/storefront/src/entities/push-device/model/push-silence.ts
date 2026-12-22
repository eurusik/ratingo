import { useSyncExternalStore } from 'react';
import { pushState } from './push-state';

const SILENCE_KEY = 'ratingo:push-silence:v1';
const DAY_MS = 24 * 60 * 60 * 1000;
const SILENCE_AFTER_REFUSAL_MS = 30 * DAY_MS;
const MAX_REFUSALS = 2;

interface Silence {
  refusals: number;
  refusedAt: number;
  askedAt: number;
  hasAskedOnHome: boolean;
}

const NEVER_ASKED: Silence = { refusals: 0, refusedAt: 0, askedAt: 0, hasAskedOnHome: false };

const listeners = new Set<() => void>();
let withoutStorage: Silence = NEVER_ASKED;

function parse(raw: string | null): Silence {
  if (!raw) return NEVER_ASKED;
  try {
    return { ...NEVER_ASKED, ...(JSON.parse(raw) as Partial<Silence>) };
  } catch {
    return NEVER_ASKED;
  }
}

function read(): Silence {
  try {
    return parse(window.localStorage.getItem(SILENCE_KEY));
  } catch {
    return withoutStorage;
  }
}

function update(change: Partial<Silence>): void {
  const next = { ...read(), ...change };
  try {
    window.localStorage.setItem(SILENCE_KEY, JSON.stringify(next));
  } catch {
    withoutStorage = next;
  }
  listeners.forEach((listener) => listener());
}

function canBeTurnedOn(): boolean {
  const state = pushState.read();
  if (state.status === 'needs-install') return state.gap === 'browser';
  return state.status === 'off' && !state.isLost;
}

function isSilenced({ refusals, refusedAt }: Silence): boolean {
  if (refusals >= MAX_REFUSALS) return true;
  return refusals > 0 && Date.now() - refusedAt < SILENCE_AFTER_REFUSAL_MS;
}

export function canOfferPush(): boolean {
  return canBeTurnedOn() && !isSilenced(read());
}

export function canAskAboutPush(): boolean {
  return canOfferPush() && Date.now() - read().askedAt >= DAY_MS;
}

export function canAskOnHome(): boolean {
  return canAskAboutPush() && !read().hasAskedOnHome;
}

export function rememberAsked(): void {
  update({ askedAt: Date.now() });
}

export function rememberAskedOnHome(): void {
  update({ askedAt: Date.now(), hasAskedOnHome: true });
}

export function refusePush(): void {
  update({ refusals: read().refusals + 1, refusedAt: Date.now() });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const stopWatchingState = pushState.subscribe(listener);
  return () => {
    listeners.delete(listener);
    stopWatchingState();
  };
}

const offersNothing = () => false;

export function useCanOfferPush(): boolean {
  return useSyncExternalStore(subscribe, canOfferPush, offersNothing);
}

export function useCanAskOnHome(): boolean {
  return useSyncExternalStore(subscribe, canAskOnHome, offersNothing);
}
