import { MAIN_CONTENT_ID } from '../app-shell/app-shell';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export const LIST_END_PROPS = { 'data-list-end': '' } as const;

const LIST_END_SELECTOR = '[data-list-end]';

export function scrollToTop(): void {
  const prefersReducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
  window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  document.getElementById(MAIN_CONTENT_ID)?.focus({ preventScroll: true });
}

export function isListEndInView(): boolean {
  return [...document.querySelectorAll(LIST_END_SELECTOR)].some((element) => {
    const { top, bottom } = element.getBoundingClientRect();
    return top < window.innerHeight && bottom > 0;
  });
}
