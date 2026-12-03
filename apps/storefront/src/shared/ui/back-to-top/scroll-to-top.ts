import { MAIN_CONTENT_ID } from '../app-shell/app-shell';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export function scrollToTop({ movesFocus = true }: { movesFocus?: boolean } = {}): void {
  const prefersReducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
  window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  if (movesFocus) document.getElementById(MAIN_CONTENT_ID)?.focus({ preventScroll: true });
}
