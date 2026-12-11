'use client';

import { useState } from 'react';
import { currentLocationKey } from './scroll-memory';

const viewStateByLocation = new Map<string, unknown>();
let returningTo: string | null = null;

export function markReturningHere(): void {
  returningTo = currentLocationKey();
}

export function finishReturning(): void {
  returningTo = null;
}

function memoryKey(slot: string): string {
  return `${currentLocationKey()}#${slot}`;
}

function initialFor<T>(slot: string | undefined, initial: T): T {
  if (slot === undefined || typeof window === 'undefined') return initial;
  const key = memoryKey(slot);
  if (returningTo === currentLocationKey() && viewStateByLocation.has(key)) {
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
    if (slot !== undefined) viewStateByLocation.set(memoryKey(slot), value);
    setState(value);
  };

  return [state, remember];
}
