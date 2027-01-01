'use client';

import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { isReturningHere } from './view-memory';

const NAV_TRANSITION_ATTRIBUTE = 'data-nav-transition';
const REVEAL_MS = 180;

const subscribeToNothing = () => () => {};

function useIsHydrating(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    () => false,
    () => true,
  );
}

function isScreenMoving(root: HTMLElement): boolean {
  if (root.hasAttribute(NAV_TRANSITION_ATTRIBUTE)) return true;
  try {
    return root.matches(':active-view-transition');
  } catch {
    return false;
  }
}

export function useContentReveal<T extends HTMLElement>(isEnabled = true, fromOpacity = 0) {
  const ref = useRef<T>(null);
  const wasServerRendered = useRef(useIsHydrating());
  const wasShown = useRef(false);

  useLayoutEffect(() => {
    const element = ref.current;
    const wasShownBefore = wasShown.current;
    wasShown.current = isEnabled;
    if (!isEnabled || !element || wasServerRendered.current) return;
    if (wasShownBefore || isReturningHere()) return;
    if (typeof element.animate !== 'function') return;
    if (isScreenMoving(document.documentElement)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    element.animate([{ opacity: fromOpacity }, { opacity: 1 }], {
      duration: REVEAL_MS,
      easing: 'ease-out',
    });
  }, [isEnabled, fromOpacity]);

  return ref;
}
