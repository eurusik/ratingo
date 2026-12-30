import { prefersReducedMotion } from '../layout/motion';
import { afterNextPaint } from './next-paint';

const EXITING_OVERLAYS = ['.dropdown__popover', '.modal__backdrop', '.drawer__backdrop'];
const OVERLAY_SELECTOR = ['.sheet__overlay', ...EXITING_OVERLAYS].join();
const CLOSING_OVERLAY_SELECTOR = [
  '.sheet__overlay[data-closed]',
  ...EXITING_OVERLAYS.map((overlay) => `${overlay}[data-exiting]`),
].join();
const LONGEST_CLOSING_MS = 700;

function isOnScreen(selector: string): boolean {
  return document.visibilityState !== 'hidden' && document.querySelector(selector) !== null;
}

function whenClosingOverlaysAreRemoved(): Promise<void> {
  return new Promise((resolve) => {
    const finish = () => {
      observer.disconnect();
      clearTimeout(timer);
      resolve();
    };
    const observer = new MutationObserver(() => {
      if (!isOnScreen(CLOSING_OVERLAY_SELECTOR)) finish();
    });
    const timer = setTimeout(finish, LONGEST_CLOSING_MS);
    observer.observe(document.body, { childList: true, subtree: true });
  });
}

export function hasOverlayOnScreen(): boolean {
  return isOnScreen(OVERLAY_SELECTOR);
}

export async function whenClosingOverlaysAreGone(): Promise<void> {
  await afterNextPaint();
  if (!isOnScreen(CLOSING_OVERLAY_SELECTOR)) return;
  await whenClosingOverlaysAreRemoved();
  if (prefersReducedMotion()) await afterNextPaint();
}
