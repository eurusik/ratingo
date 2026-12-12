'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { motionScrollBehavior } from '@/shared/lib';
import { dialogOf, pixelsOf, scrollContainerOf } from '../lib/scroll-container';
import { nextRevealTop } from './reveal-next';

const STABLE_FRAMES = 3;
const MAX_WAIT_MS = 2000;
const MAX_FRAME_MS = 50;
const USER_INPUT = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
const MODIFIER_KEYS = new Set(['Shift', 'Meta', 'Control', 'Alt']);

interface RevealNextOptions {
  listRef: RefObject<HTMLElement | null>;
  headerRef: RefObject<HTMLElement | null>;
  nextRowSelector?: string;
  seasonNumber: number;
}

interface RevealTarget {
  list: HTMLElement;
  row: HTMLElement;
  scroller: HTMLElement;
}

function isOnScreen(box: DOMRect): boolean {
  return (
    box.left < window.innerWidth && box.right > 0 && box.top < window.innerHeight && box.bottom > 0
  );
}

function isDeliberateInput(event: Event): boolean {
  if (!(event instanceof KeyboardEvent)) return true;
  return !event.repeat && !MODIFIER_KEYS.has(event.key);
}

function findTarget(list: HTMLElement | null, selector: string): RevealTarget | undefined {
  const row = list?.querySelector<HTMLElement>(selector);
  const scroller = row ? scrollContainerOf(row) : undefined;
  return list && row && scroller ? { list, row, scroller } : undefined;
}

function createSettleWatch() {
  let stableFrames = 0;
  let lastPosition = '';
  return (scroller: HTMLElement): boolean => {
    const box = scroller.getBoundingClientRect();
    const position = `${box.left}:${box.top}:${box.width}:${box.height}`;
    stableFrames = position === lastPosition && isOnScreen(box) ? stableFrames + 1 : 0;
    lastPosition = position;
    return stableFrames >= STABLE_FRAMES;
  };
}

function createWaitBudget() {
  let waitedMs = 0;
  let lastFrameAt: number | undefined;
  return (now: number): boolean => {
    waitedMs += lastFrameAt === undefined ? 0 : Math.min(now - lastFrameAt, MAX_FRAME_MS);
    lastFrameAt = now;
    return waitedMs <= MAX_WAIT_MS;
  };
}

function reveal({ list, row, scroller }: RevealTarget, header: HTMLElement | null): void {
  const rowBox = row.getBoundingClientRect();
  const scrollerBox = scroller.getBoundingClientRect();
  const top = nextRevealTop({
    scrollTop: scroller.scrollTop,
    maxScrollTop: scroller.scrollHeight - scroller.clientHeight,
    viewportHeight: scroller.clientHeight,
    headerHeight: header?.offsetHeight ?? 0,
    bottomInset: pixelsOf(getComputedStyle(list).paddingBottom),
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
    const dialog = dialogOf(headerRef.current ?? listRef.current);
    if (!dialog) return;
    const disarm = (event: Event) => {
      if (isDeliberateInput(event)) isArmed.current = false;
    };
    const options = { capture: true, passive: true };
    USER_INPUT.forEach((type) => dialog.addEventListener(type, disarm, options));
    return () => USER_INPUT.forEach((type) => dialog.removeEventListener(type, disarm, options));
  }, [headerRef, listRef]);

  useEffect(() => {
    if (!nextRowSelector || !isArmed.current) return;
    const hasTimeLeft = createWaitBudget();
    const hasSettled = createSettleWatch();
    let target: RevealTarget | undefined;
    let frame = 0;

    const tick = (now: number) => {
      if (!isArmed.current || !hasTimeLeft(now)) return;
      target ??= findTarget(listRef.current, nextRowSelector);
      if (target && hasSettled(target.scroller)) {
        isArmed.current = false;
        reveal(target, headerRef.current);
        return;
      }
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [nextRowSelector, listRef, headerRef]);
}
