'use client';

import { useEffect, useRef } from 'react';
import type { PressEvent } from 'react-aria';

const SCROLL_SETTLE_MS = 200;

const lastScroll: { source: Node | null; at: number } = {
  source: null,
  at: Number.NEGATIVE_INFINITY,
};
let isWatchingScrolls = false;

function rememberScroll(event: Event): void {
  lastScroll.source = event.target instanceof Node ? event.target : null;
  lastScroll.at = performance.now();
}

function watchScrolls(): void {
  if (isWatchingScrolls) return;
  isWatchingScrolls = true;
  document.addEventListener('scroll', rememberScroll, { capture: true, passive: true });
}

export function isScrollSettling(element: Element, now: number): boolean {
  const { source, at } = lastScroll;
  return source !== null && source.contains(element) && now - at < SCROLL_SETTLE_MS;
}

export interface ScrollSafePressHandlers {
  onPressStart: (event: PressEvent) => void;
  onPress: (event: PressEvent) => void;
}

export function useScrollSafePress(onPress: (event: PressEvent) => void): ScrollSafePressHandlers {
  const stopsScroll = useRef(false);
  useEffect(watchScrolls, []);

  return {
    onPressStart: (event) => {
      stopsScroll.current =
        event.pointerType === 'touch' && isScrollSettling(event.target, performance.now());
    },
    onPress: (event) => {
      if (stopsScroll.current) return;
      onPress(event);
    },
  };
}
