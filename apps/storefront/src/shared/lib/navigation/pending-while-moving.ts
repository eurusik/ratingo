'use client';

import { useLayoutEffect, useState } from 'react';
import { isNavigationTransitionRunning, onNavigationTransitionEnd } from './next-paint';

export function usePendingWhileMoving(isPending: boolean): boolean {
  const [isHeld, setIsHeld] = useState(isPending);
  if (isPending && !isHeld) setIsHeld(true);

  useLayoutEffect(() => {
    if (isPending || !isHeld) return;
    const release = () => setIsHeld(false);
    if (isNavigationTransitionRunning()) return onNavigationTransitionEnd(release);
    release();
  }, [isPending, isHeld]);

  return isPending || isHeld;
}
