'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { dialogOf, scrollContainerOf } from '../lib/scroll-container';

const STABLE_FRAMES = 3;
const MAX_WAIT_MS = 2000;
const MAX_FRAME_MS = 50;
const USER_INPUT = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
const MODIFIER_KEYS = new Set(['Shift', 'Meta', 'Control', 'Alt']);

interface RevealNextOptions {
  headerRef: RefObject<HTMLElement | null>;
  targetIndex?: number;
  seasonNumber: number;
  reveal: (index: number) => void;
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

export function useRevealNext({
  headerRef,
  targetIndex,
  seasonNumber,
  reveal,
}: RevealNextOptions): void {
  const isArmed = useRef(true);
  const openedSeason = useRef(seasonNumber);

  useEffect(() => {
    if (seasonNumber !== openedSeason.current) isArmed.current = false;
  }, [seasonNumber]);

  useEffect(() => {
    const dialog = dialogOf(headerRef.current);
    if (!dialog) return;
    const disarm = (event: Event) => {
      if (isDeliberateInput(event)) isArmed.current = false;
    };
    const options = { capture: true, passive: true };
    USER_INPUT.forEach((type) => dialog.addEventListener(type, disarm, options));
    return () => USER_INPUT.forEach((type) => dialog.removeEventListener(type, disarm, options));
  }, [headerRef]);

  useEffect(() => {
    if (targetIndex === undefined || !isArmed.current) return;
    const hasTimeLeft = createWaitBudget();
    const hasSettled = createSettleWatch();
    let frame = 0;

    const tick = (now: number) => {
      if (!isArmed.current || !hasTimeLeft(now)) return;
      const scroller = headerRef.current ? scrollContainerOf(headerRef.current) : undefined;
      if (scroller && hasSettled(scroller)) {
        isArmed.current = false;
        reveal(targetIndex);
        return;
      }
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [targetIndex, headerRef, reveal]);
}
