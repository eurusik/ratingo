'use client';

import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import { scrollContainerOf } from '../lib/scroll-container';

function isScrolledPastPadding(scroller: HTMLElement): boolean {
  return scroller.scrollTop > parseFloat(getComputedStyle(scroller).paddingTop || '0');
}

export function useHeaderStuck(
  headerRef: RefObject<HTMLElement | null>,
  layoutKey: unknown,
): boolean {
  const [isStuck, setStuck] = useState(false);

  useLayoutEffect(() => {
    const header = headerRef.current;
    const scroller = header ? scrollContainerOf(header) : undefined;
    setStuck(scroller ? isScrolledPastPadding(scroller) : false);
  }, [headerRef, layoutKey]);

  useEffect(() => {
    const dialog = headerRef.current?.closest('[role="dialog"]');
    if (!dialog) return;
    const update = (event: Event) => {
      const header = headerRef.current;
      const target = event.target;
      if (!header || !(target instanceof HTMLElement) || !target.contains(header)) return;
      setStuck(isScrolledPastPadding(target));
    };
    const options = { capture: true, passive: true };
    dialog.addEventListener('scroll', update, options);
    return () => dialog.removeEventListener('scroll', update, options);
  }, [headerRef]);

  return isStuck;
}
