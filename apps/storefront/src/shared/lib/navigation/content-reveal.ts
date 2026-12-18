'use client';

import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';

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

export function useContentReveal<T extends HTMLElement>(isEnabled = true) {
  const ref = useRef<T>(null);
  const wasServerRendered = useRef(useIsHydrating());

  useLayoutEffect(() => {
    const element = ref.current;
    if (!isEnabled || !element || wasServerRendered.current) return;
    if (typeof element.animate !== 'function') return;
    if (isScreenMoving(document.documentElement)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: REVEAL_MS, easing: 'ease-out' });
  }, [isEnabled]);

  return ref;
}
