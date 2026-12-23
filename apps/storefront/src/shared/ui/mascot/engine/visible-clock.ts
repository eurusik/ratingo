import type { Actor } from './mascot-actor';

const LONGEST_FRAME_SECONDS = 0.05;
const CALM_FRAME_MS = 32;

export function runWhileVisible(stage: Element, actor: Actor): () => void {
  let isOnScreen = false;
  let frame = 0;
  let lastTick = 0;

  const run = (now: number) => {
    const elapsed = Math.max(0, now - lastTick);
    if (actor.isMoving || elapsed >= CALM_FRAME_MS) {
      lastTick = now;
      actor.tick(Math.min(LONGEST_FRAME_SECONDS, elapsed / 1000));
    }
    frame = requestAnimationFrame(run);
  };

  const update = () => {
    const shouldRun = isOnScreen && !document.hidden;
    if (shouldRun === Boolean(frame)) return;
    if (shouldRun) {
      lastTick = performance.now();
      frame = requestAnimationFrame(run);
      return;
    }
    cancelAnimationFrame(frame);
    frame = 0;
  };

  const observer = new IntersectionObserver((entries) => {
    isOnScreen = entries.at(-1)?.isIntersecting ?? false;
    update();
  });
  observer.observe(stage);
  document.addEventListener('visibilitychange', update);

  return () => {
    observer.disconnect();
    document.removeEventListener('visibilitychange', update);
    cancelAnimationFrame(frame);
  };
}
