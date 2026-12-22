import { motionScrollBehavior } from '@/shared/lib';

const EDGE_GAP_PX = 12;
export const DIALOG_SELECTOR = '[role="dialog"]';

export function scrollerOf(element: HTMLElement): HTMLElement | null {
  let parent = element.parentElement;
  while (parent && parent !== document.body && !parent.matches(DIALOG_SELECTOR)) {
    const { overflowY } = getComputedStyle(parent);
    if (overflowY === 'auto' || overflowY === 'scroll') return parent;
    parent = parent.parentElement;
  }
  return null;
}

function nearestShift(item: DOMRect, view: DOMRect): number {
  if (item.top < view.top + EDGE_GAP_PX) return item.top - view.top - EDGE_GAP_PX;
  if (item.bottom <= view.bottom - EDGE_GAP_PX) return 0;
  const toBottom = item.bottom - view.bottom + EDGE_GAP_PX;
  return Math.min(toBottom, item.top - view.top - EDGE_GAP_PX);
}

export function revealInScroller(element: HTMLElement): void {
  const behavior = motionScrollBehavior();
  const scroller = scrollerOf(element);
  if (!scroller) {
    element.scrollIntoView({ block: 'nearest', behavior });
    return;
  }
  const item = element.getBoundingClientRect();
  const view = scroller.getBoundingClientRect();
  scroller.scrollBy({ top: nearestShift(item, view), behavior });
}
