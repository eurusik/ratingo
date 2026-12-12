'use client';

import { useSyncExternalStore } from 'react';

const subscribeToNothing = () => () => {};
const readServerValue = () => false;

export function useTrueAfterHydration(readClientValue: () => boolean): boolean {
  return useSyncExternalStore(subscribeToNothing, readClientValue, readServerValue);
}
