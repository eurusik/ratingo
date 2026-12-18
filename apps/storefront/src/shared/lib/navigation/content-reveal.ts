'use client';

import { useLayoutEffect, useRef } from 'react';

const NAV_TRANSITION_ATTRIBUTE = 'data-nav-transition';
const REVEAL_MS = 180;

let isHydrated = false;

export function markAppHydrated(): void {
  isHydrated = true;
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

  useLayoutEffect(() => {
    const element = ref.current;
    if (!isEnabled || !element || !isHydrated) return;
    if (isScreenMoving(document.documentElement)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: REVEAL_MS, easing: 'ease-out' });
  }, [isEnabled]);

  return ref;
}
