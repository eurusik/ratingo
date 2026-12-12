const SCROLLABLE = new Set(['auto', 'scroll']);
const CLIPPING = new Set([...SCROLLABLE, 'hidden']);
const DIALOG_SELECTOR = '[role="dialog"]';

export function dialogOf(element: Element | null | undefined): Element | null {
  return element?.closest(DIALOG_SELECTOR) ?? null;
}

function closestWithOverflow(
  element: HTMLElement,
  overflows: Set<string>,
): HTMLElement | undefined {
  const boundary = dialogOf(element);
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (overflows.has(getComputedStyle(parent).overflowY)) return parent;
    if (parent === boundary) return undefined;
  }
  return undefined;
}

export function scrollContainerOf(element: HTMLElement): HTMLElement | undefined {
  return closestWithOverflow(element, SCROLLABLE);
}

export function viewportOf(element: HTMLElement): HTMLElement | undefined {
  return closestWithOverflow(element, CLIPPING);
}

export function pixelsOf(value: string): number {
  return parseFloat(value) || 0;
}
