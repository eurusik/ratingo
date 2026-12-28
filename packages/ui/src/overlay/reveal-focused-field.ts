const FIELD_GAP_PX = 12;

export function revealFocusedFieldWithin(scroller: HTMLElement): void {
  const active = document.activeElement;
  if (!active || active === scroller || !scroller.contains(active)) return;
  const field = active.getBoundingClientRect();
  const view = scroller.getBoundingClientRect();
  const hiddenAbove = view.top + FIELD_GAP_PX - field.top;
  const hiddenBelow = field.bottom + FIELD_GAP_PX - view.bottom;
  if (hiddenAbove > 0) scroller.scrollTop -= hiddenAbove;
  else if (hiddenBelow > 0) scroller.scrollTop += Math.min(hiddenBelow, -hiddenAbove);
}
