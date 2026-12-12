const SCROLLABLE = new Set(['auto', 'scroll']);

export function scrollContainerOf(element: HTMLElement): HTMLElement | undefined {
  const boundary = element.closest('[role="dialog"]');
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (SCROLLABLE.has(getComputedStyle(parent).overflowY)) return parent;
    if (parent === boundary) return undefined;
  }
  return undefined;
}
