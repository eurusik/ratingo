const FIELD_GAP_PX = 12;
const STEP_BAR_SELECTOR = '[data-step-bar]';

function visibleBottom(scroller: HTMLElement, field: Element): number {
  const bottom = scroller.getBoundingClientRect().bottom;
  const bar = scroller.querySelector(STEP_BAR_SELECTOR);
  if (!bar || bar.contains(field)) return bottom;
  return Math.min(bottom, bar.getBoundingClientRect().top);
}

export function revealFocusedFieldWithin(scroller: HTMLElement): void {
  const active = document.activeElement;
  if (!active || active === scroller || !scroller.contains(active)) return;
  const field = active.getBoundingClientRect();
  const hiddenAbove = scroller.getBoundingClientRect().top + FIELD_GAP_PX - field.top;
  const hiddenBelow = field.bottom + FIELD_GAP_PX - visibleBottom(scroller, active);
  if (hiddenAbove > 0) scroller.scrollTop -= hiddenAbove;
  else if (hiddenBelow > 0) scroller.scrollTop += Math.min(hiddenBelow, -hiddenAbove);
}
