import { afterNextPaint } from './next-paint';

const SHEET_SELECTOR = '.sheet__overlay';
const CLOSING_SHEET_SELECTOR = `${SHEET_SELECTOR}[data-closed]`;
const LONGEST_CLOSING_MS = 700;

function isOnScreen(selector: string): boolean {
  return document.visibilityState !== 'hidden' && document.querySelector(selector) !== null;
}

export function hasSheetOnScreen(): boolean {
  return isOnScreen(SHEET_SELECTOR);
}

export async function whenClosingSheetsAreGone(): Promise<void> {
  const deadline = performance.now() + LONGEST_CLOSING_MS;
  await afterNextPaint();
  if (!isOnScreen(CLOSING_SHEET_SELECTOR)) return;
  while (isOnScreen(CLOSING_SHEET_SELECTOR) && performance.now() < deadline) {
    await afterNextPaint();
  }
  await afterNextPaint();
}
