'use client';

import { useSyncExternalStore } from 'react';
import { tokenStorage } from '@ratingo/web-core/auth';

const subscribeToNothing = () => () => {};

export function useExpectsUser(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    () => tokenStorage.hasTokens(),
    () => false,
  );
}
