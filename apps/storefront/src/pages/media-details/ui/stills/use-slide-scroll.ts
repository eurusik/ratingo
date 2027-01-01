'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { prefersReducedMotion } from '@/shared/lib';

interface SlideScrollOptions {
  scrollerRef: RefObject<HTMLElement | null>;
  index: number;
  count: number;
  onIndexChange: (index: number) => void;
}

const widthOf = (scroller: HTMLElement) => scroller.getBoundingClientRect().width;

export function useSlideScroll({ scrollerRef, index, count, onIndexChange }: SlideScrollOptions) {
  const shownIndex = useRef(index);
  const target = useRef<number | null>(null);

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || shownIndex.current === index) return;
    shownIndex.current = index;
    scroller.scrollLeft = index * widthOf(scroller);
  }, [scrollerRef, index]);

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const keepPlace = () => {
      scroller.scrollLeft = shownIndex.current * widthOf(scroller);
    };
    keepPlace();
    const observer = new ResizeObserver(keepPlace);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [scrollerRef]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    let lastWidth = widthOf(scroller);
    const follow = () => {
      const width = widthOf(scroller);
      const isResizing = width !== lastWidth;
      lastWidth = width;
      if (isResizing || width === 0) return;
      const next = Math.min(Math.max(Math.round(scroller.scrollLeft / width), 0), count - 1);
      if (next === target.current) target.current = null;
      if (next === shownIndex.current) return;
      shownIndex.current = next;
      onIndexChange(next);
    };
    const forgetTarget = () => {
      target.current = null;
    };
    scroller.addEventListener('scroll', follow, { passive: true });
    scroller.addEventListener('pointerdown', forgetTarget);
    scroller.addEventListener('wheel', forgetTarget, { passive: true });
    return () => {
      scroller.removeEventListener('scroll', follow);
      scroller.removeEventListener('pointerdown', forgetTarget);
      scroller.removeEventListener('wheel', forgetTarget);
    };
  }, [scrollerRef, count, onIndexChange]);

  const goTo = useCallback(
    (next: number) => {
      const scroller = scrollerRef.current;
      if (!scroller) return;
      const reachable = Math.min(Math.max(next, 0), count - 1);
      target.current = reachable;
      scroller.scrollTo({
        left: reachable * widthOf(scroller),
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
    },
    [scrollerRef, count],
  );

  const goBy = useCallback(
    (step: number) => goTo((target.current ?? shownIndex.current) + step),
    [goTo],
  );

  return { goTo, goBy };
}
