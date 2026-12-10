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
    let isOnScreen = true;
    const update = () => moving.toggleAttribute('data-paused', !isOnScreen || document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      isOnScreen = entry.isIntersecting;
      update();
    });
    observer.observe(frame);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, [isActive]);

  return { frameRef, movingRef };
}
