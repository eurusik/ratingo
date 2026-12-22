import { prefersReducedMotion } from '@/shared/lib';
import { DIALOG_SELECTOR, scrollerOf } from './reveal-in-scroller';

const SHORTEST_GLIDE_MS = 420;
const LONGEST_GLIDE_MS = 900;
const GLIDE_MS_PER_PX = 0.35;
const LONGEST_WAIT_FOR_SCROLLER_MS = 2000;
const INTERRUPTIONS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

function easeInOut(progress: number): number {
  return progress < 0.5 ? 4 * progress ** 3 : 1 - (2 - 2 * progress) ** 3 / 2;
}

function readyScrollerOf(element: HTMLElement): HTMLElement | Window | null {
  return scrollerOf(element) ?? (element.closest(DIALOG_SELECTOR) ? null : window);
}

function reachableOffset(element: HTMLElement, scroller: HTMLElement | Window): number {
  const item = element.getBoundingClientRect();
  const view =
    scroller instanceof HTMLElement
      ? scroller.getBoundingClientRect()
      : { top: 0, height: window.innerHeight };
  const content = scroller instanceof HTMLElement ? scroller : document.documentElement;
  const roomAbove = content.scrollTop;
  const roomBelow = content.scrollHeight - content.clientHeight - content.scrollTop;
  const offset = item.top - view.top - (view.height - item.height) / 2;
  return Math.max(-roomAbove, Math.min(offset, roomBelow));
}

function glideDuration(distance: number): number {
  const duration = SHORTEST_GLIDE_MS + Math.abs(distance) * GLIDE_MS_PER_PX;
  return Math.min(duration, LONGEST_GLIDE_MS);
}

export function glideToCenter(element: HTMLElement): () => void {
  let frame = 0;
  let requestedAt: number | null = null;
  let glide: { startedAt: number; duration: number; travelled: number } | null = null;

  const stop = () => {
    cancelAnimationFrame(frame);
    INTERRUPTIONS.forEach((type) => window.removeEventListener(type, stop));
  };
  const step = (now: number) => {
    requestedAt ??= now;
    const scroller = readyScrollerOf(element);
    if (!scroller) {
      if (now - requestedAt < LONGEST_WAIT_FOR_SCROLLER_MS) frame = requestAnimationFrame(step);
      else stop();
      return;
    }
    const offset = reachableOffset(element, scroller);
    glide ??= {
      startedAt: now,
      duration: prefersReducedMotion() ? 0 : glideDuration(offset),
      travelled: 0,
    };
    const elapsed = now - glide.startedAt;
    const progress = elapsed >= glide.duration ? 1 : elapsed / glide.duration;
    const eased = easeInOut(progress);
    const shareOfRest = (eased - glide.travelled) / (1 - glide.travelled);
    scroller.scrollBy({ top: offset * shareOfRest, behavior: 'instant' });
    glide.travelled = eased;
    if (progress < 1) frame = requestAnimationFrame(step);
    else stop();
  };

  INTERRUPTIONS.forEach((type) => window.addEventListener(type, stop, { passive: true }));
  frame = requestAnimationFrame(step);
  return stop;
}
