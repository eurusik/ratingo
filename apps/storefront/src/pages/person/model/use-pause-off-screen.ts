'use client';

import { useEffect, useRef } from 'react';

export function usePauseOffScreen<Frame extends HTMLElement, Moving extends HTMLElement>(
  isActive: boolean,
) {
  const frameRef = useRef<Frame>(null);
  const movingRef = useRef<Moving>(null);

  useEffect(() => {
    const frame = frameRef.current;
    const moving = movingRef.current;
    if (!frame || !moving) return;
    const observer = new IntersectionObserver(([entry]) => {
      moving.toggleAttribute('data-paused', !entry.isIntersecting);
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, [isActive]);

  return { frameRef, movingRef };
}
