'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';

export function useKeptMotion(ref: RefObject<HTMLElement | null>): void {
  const leftAt = useRef<Array<Animation['currentTime']>>([]);

  useLayoutEffect(() => {
    const element = ref.current;
    if (typeof element?.getAnimations !== 'function') return;
    const animations = () => element.getAnimations();
    animations().forEach((animation, index) => {
      const time = leftAt.current[index];
      if (time != null) animation.currentTime = time;
    });
    return () => {
      leftAt.current = animations().map((animation) => animation.currentTime);
    };
  }, [ref]);
}
