import { ramp } from './engine/geometry';

const FADE_IN_MS = 240;

export function fadeInFrameByFrame(element: HTMLElement, onEnd: () => void): () => void {
  let startedAt: number | undefined;
  let frame = 0;

  const draw = (now: number) => {
    startedAt ??= now;
    const elapsed = now - startedAt;
    element.style.opacity = String(ramp(0, FADE_IN_MS, elapsed));
    if (elapsed < FADE_IN_MS) frame = requestAnimationFrame(draw);
    else onEnd();
  };
  frame = requestAnimationFrame(draw);

  return () => {
    cancelAnimationFrame(frame);
    element.style.opacity = '';
  };
}
