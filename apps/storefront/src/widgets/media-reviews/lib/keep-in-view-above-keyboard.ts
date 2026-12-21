import type { RefObject } from 'react';

export function keepInViewAboveKeyboard(target: RefObject<HTMLElement | null>): () => void {
  let frame = 0;
  const show = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => target.current?.scrollIntoView({ block: 'nearest' }));
  };

  show();
  window.visualViewport?.addEventListener('resize', show);
  return () => {
    cancelAnimationFrame(frame);
    window.visualViewport?.removeEventListener('resize', show);
  };
}
