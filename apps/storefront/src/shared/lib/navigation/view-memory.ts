'use client';

import { useLayoutEffect, useState } from 'react';
import { currentLocationKey } from './scroll-memory';

const REMEMBERED_SLOTS = 200;

const viewStateByLocation = new Map<string, unknown>();
let returningTo: string | null = null;

export function markReturningHere(): void {
  returningTo = currentLocationKey();
}

export function finishReturning(): void {
  returningTo = null;
}

export function isReturningHere(): boolean {
  return returningTo === currentLocationKey();
}

function memoryKey(slot: string): string {
  return `${currentLocationKey()}#${slot}`;
}

function rememberSlot(key: string, value: unknown): void {
  viewStateByLocation.delete(key);
  viewStateByLocation.set(key, value);
  if (viewStateByLocation.size <= REMEMBERED_SLOTS) return;
  const oldest = viewStateByLocation.keys().next().value;
  if (oldest !== undefined) viewStateByLocation.delete(oldest);
}

function initialFor<T>(slot: string | undefined, initial: T): T {
  if (slot === undefined || typeof window === 'undefined') return initial;
  const key = memoryKey(slot);
  if (isReturningHere() && viewStateByLocation.has(key)) {
    return viewStateByLocation.get(key) as T;
  }
  viewStateByLocation.delete(key);
  return initial;
}

export function useRememberedState<T>(
  slot: string | undefined,
  initial: T,
): [T, (value: T) => void] {
  const [state, setState] = useState<T>(() => initialFor(slot, initial));

  const remember = (value: T) => {
    if (slot !== undefined) rememberSlot(memoryKey(slot), value);
    setState(value);
  };

  return [state, remember];
}

export function useForgetOnNewVisit(forget: () => void): void {
  useLayoutEffect(() => {
    if (!isReturningHere()) forget();
  }, [forget]);
}
