'use client';

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from 'react';
import { prefersReducedMotion } from '@/shared/lib';
import { DETAILS_REVEAL } from '@/pages/media-details/model/details-reveal';
import { MOVING_BLOCK_SELECTOR } from '@/pages/media-details/model/refresh/moving-block';
import { useIsRefreshArriving } from './page-refresh';

const MOVE_MS = 320;
const MOVE: KeyframeAnimationOptions = {
  duration: MOVE_MS,
  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  composite: 'add',
};

const ExpectShiftContext = createContext<() => void>(() => {});

export function useExpectShift(): () => void {
  return use(ExpectShiftContext);
}

function sizesIn(element: HTMLElement): string {
  return [element, ...element.querySelectorAll<HTMLElement>(':scope > *')]
    .map((box) => box.offsetHeight)
    .join();
}

interface MovingBlocksProps {
  className: string;
  children: ReactNode;
}

export function MovingBlocks({ className, children }: MovingBlocksProps) {
  const container = useRef<HTMLDivElement>(null);
  const isArriving = useIsRefreshArriving();
  const canMove = useRef(false);
  const isShiftExpected = useRef(false);
  const expectShift = useCallback(() => {
    isShiftExpected.current = !prefersReducedMotion();
  }, []);

  useLayoutEffect(() => {
    canMove.current = isArriving && !prefersReducedMotion();
  }, [isArriving]);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let lastTops: ReadonlyMap<HTMLElement, number> | undefined;
    let lastSizes = sizesIn(element);
    let lastScroll = window.scrollY;
    const rememberScroll = () => {
      if (sizesIn(element) === lastSizes) lastScroll = window.scrollY;
    };
    const observer = new ResizeObserver(() => {
      const heldByBrowser = window.scrollY - lastScroll;
      const isMoving = canMove.current || isShiftExpected.current;
      isShiftExpected.current = false;
      const tops = new Map<HTMLElement, number>();
      for (const block of element.querySelectorAll<HTMLElement>(MOVING_BLOCK_SELECTOR)) {
        const top = block.offsetTop;
        const lastTop = lastTops?.get(block);
        tops.set(block, top);
        if (!isMoving || !lastTops) continue;
        if (lastTop === undefined) {
          block.animate([{ opacity: 0 }, { opacity: 1 }], MOVE_MS);
          continue;
        }
        const shift = top - lastTop - heldByBrowser;
        if (top === lastTop || shift === 0) continue;
        block.animate([{ transform: `translateY(${-shift}px)` }, { transform: 'none' }], MOVE);
      }
      lastTops = tops;
      lastSizes = sizesIn(element);
      lastScroll = window.scrollY;
    });
    observer.observe(element);
    for (const column of element.children) observer.observe(column);
    window.addEventListener('scroll', rememberScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', rememberScroll);
    };
  }, []);

  return (
    <ExpectShiftContext value={expectShift}>
      <div ref={container} {...DETAILS_REVEAL} className={className}>
        {children}
      </div>
    </ExpectShiftContext>
  );
}
