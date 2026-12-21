import type { RefObject } from 'react';
import { revealInScroller } from './reveal-in-scroller';

const KEYBOARD_SETTLES_MS = 200;

export function keepInViewAboveKeyboard(target: RefObject<HTMLElement | null>): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const show = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (target.current) revealInScroller(target.current, 'nearest');
    }, KEYBOARD_SETTLES_MS);
  };

  show();
  window.visualViewport?.addEventListener('resize', show);
  return () => {
    clearTimeout(timer);
    window.visualViewport?.removeEventListener('resize', show);
  };
}
