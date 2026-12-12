'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { motionScrollBehavior } from '@/shared/lib';
import { scrollContainerOf } from '../lib/scroll-container';
import { nextRevealTop } from './reveal-next';

const STABLE_FRAMES = 3;
const MAX_WAIT_FRAMES = 120;
const USER_INPUT = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

interface RevealNextOptions {
  listRef: RefObject<HTMLElement | null>;
  headerRef: RefObject<HTMLElement | null>;
  nextRowSelector?: string;
  seasonNumber: number;
}

function isOnScreen(box: DOMRect): boolean {
  return (
    box.left < window.innerWidth && box.right > 0 && box.top < window.innerHeight && box.bottom > 0
  );
}

function bottomInsetOf(list: HTMLElement): number {
  return parseFloat(getComputedStyle(list).paddingBottom || '0');
}

function reveal(
  row: HTMLElement,
  list: HTMLElement,
  scroller: HTMLElement,
  header: HTMLElement | null,
): void {
  const rowBox = row.getBoundingClientRect();
  const scrollerBox = scroller.getBoundingClientRect();
  const top = nextRevealTop({
    scrollTop: scroller.scrollTop,
    maxScrollTop: scroller.scrollHeight - scroller.clientHeight,
    viewportHeight: scroller.clientHeight,
    headerHeight: header?.offsetHeight ?? 0,
    bottomInset: bottomInsetOf(list),
    rowTop: rowBox.top - scrollerBox.top,
    rowHeight: rowBox.height,
  });
  if (top !== undefined) scroller.scrollTo({ top, behavior: motionScrollBehavior() });
}

export function useRevealNext({
  listRef,
  headerRef,
  nextRowSelector,
  seasonNumber,
}: RevealNextOptions): void {
  const isArmed = useRef(true);
  const openedSeason = useRef(seasonNumber);

  useEffect(() => {
    if (seasonNumber !== openedSeason.current) isArmed.current = false;
  }, [seasonNumber]);

  useEffect(() => {
    const dialog = (headerRef.current ?? listRef.current)?.closest('[role="dialog"]');
    if (!dialog) return;
    const disarm = (event: Event) => {
      if (event instanceof KeyboardEvent && event.repeat) return;
      isArmed.current = false;
    };
    const options = { capture: true, passive: true };
    USER_INPUT.forEach((type) => dialog.addEventListener(type, disarm, options));
    return () => USER_INPUT.forEach((type) => dialog.removeEventListener(type, disarm, options));
  }, [headerRef, listRef]);

  useEffect(() => {
    if (!nextRowSelector || !isArmed.current) return;
    let framesLeft = MAX_WAIT_FRAMES;
    let frame = 0;
    let stableFrames = 0;
    let lastPosition = '';

    const tick = () => {
      framesLeft -= 1;
      if (!isArmed.current || framesLeft < 0) return;
      const list = listRef.current;
      const row = list?.querySelector<HTMLElement>(nextRowSelector);
      const scroller = row ? scrollContainerOf(row) : undefined;
      if (list && row && scroller) {
        const box = scroller.getBoundingClientRect();
        const position = `${box.left}:${box.top}:${box.width}:${box.height}`;
        stableFrames = position === lastPosition && isOnScreen(box) ? stableFrames + 1 : 0;
        lastPosition = position;
        if (stableFrames >= STABLE_FRAMES) {
          isArmed.current = false;
          reveal(row, list, scroller, headerRef.current);
          return;
        }
      }
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [nextRowSelector, listRef, headerRef]);
}
