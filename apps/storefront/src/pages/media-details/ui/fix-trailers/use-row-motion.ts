'use client';

import { useLayoutEffect, useRef } from 'react';
import { prefersReducedMotion } from '@/shared/lib';

const MOVE: KeyframeAnimationOptions = { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };

export function useRowMotion<Container extends HTMLElement>() {
  const container = useRef<Container>(null);
  const lastTops = useRef<ReadonlyMap<string, number>>(undefined);

  useLayoutEffect(() => {
    const rows = container.current?.querySelectorAll<HTMLElement>('[data-moving-row]') ?? [];
    const tops = new Map<string, number>();
    const canMove = lastTops.current !== undefined && !prefersReducedMotion();
    for (const row of rows) {
      const key = row.dataset.movingRow ?? '';
      const top = row.offsetTop;
      const lastTop = lastTops.current?.get(key);
      tops.set(key, top);
      if (!canMove || lastTop === top) continue;
      row.animate(
        lastTop === undefined
          ? [{ opacity: 0 }, { opacity: 1 }]
          : [{ transform: `translateY(${lastTop - top}px)` }, { transform: 'none' }],
        MOVE,
      );
    }
    lastTops.current = tops;
  });

  return container;
}
