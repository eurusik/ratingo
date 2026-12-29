import { prefersReducedMotion } from '../layout/motion';
import { afterNextPaint } from './next-paint';

const SHEET_SELECTOR = '.sheet__overlay';
const CLOSING_SHEET_SELECTOR = `${SHEET_SELECTOR}[data-closed]`;
const LONGEST_CLOSING_MS = 700;

function isOnScreen(selector: string): boolean {
  return document.visibilityState !== 'hidden' && document.querySelector(selector) !== null;
}

function whenClosingSheetsAreRemoved(): Promise<void> {
  return new Promise((resolve) => {
    const finish = () => {
      observer.disconnect();
      clearTimeout(timer);
      resolve();
    };
    const observer = new MutationObserver(() => {
      if (!isOnScreen(CLOSING_SHEET_SELECTOR)) finish();
    });
    const timer = setTimeout(finish, LONGEST_CLOSING_MS);
    observer.observe(document.body, { childList: true, subtree: true });
  });
}

export function hasSheetOnScreen(): boolean {
  return isOnScreen(SHEET_SELECTOR);
}

export async function whenClosingSheetsAreGone(): Promise<void> {
  await afterNextPaint();
  if (!isOnScreen(CLOSING_SHEET_SELECTOR)) return;
  await whenClosingSheetsAreRemoved();
  if (prefersReducedMotion()) await afterNextPaint();
}
