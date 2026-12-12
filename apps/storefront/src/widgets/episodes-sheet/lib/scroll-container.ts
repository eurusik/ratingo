const SCROLLABLE = new Set(['auto', 'scroll']);
const DIALOG_SELECTOR = '[role="dialog"]';

export function dialogOf(element: Element | null | undefined): Element | null {
  return element?.closest(DIALOG_SELECTOR) ?? null;
}

export function scrollContainerOf(element: HTMLElement): HTMLElement | undefined {
  const boundary = dialogOf(element);
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (SCROLLABLE.has(getComputedStyle(parent).overflowY)) return parent;
    if (parent === boundary) return undefined;
  }
  return undefined;
}

export function pixelsOf(value: string): number {
  return parseFloat(value) || 0;
}
