const FRAME_ATTRIBUTE = 'data-still';
const SCROLLABLE = new Set(['auto', 'scroll']);

export function stillFrameMarker(path: string) {
  return { [FRAME_ATTRIBUTE]: path };
}

export function findStillFrame(list: HTMLElement | null, path: string): HTMLElement | undefined {
  const frames = list?.querySelectorAll<HTMLElement>(`[${FRAME_ATTRIBUTE}]`) ?? [];
  return [...frames].find((frame) => frame.getAttribute(FRAME_ATTRIBUTE) === path);
}

function missingShift(start: number, end: number, from: number, to: number): number {
  if (start < from) return start - from;
  return end > to ? Math.min(end - to, start - from) : 0;
}

function scrollInside(scroller: HTMLElement, frame: HTMLElement): void {
  const { overflowX, overflowY } = getComputedStyle(scroller);
  const view = scroller.getBoundingClientRect();
  const box = frame.getBoundingClientRect();
  if (SCROLLABLE.has(overflowX) && scroller.scrollWidth > scroller.clientWidth) {
    scroller.scrollLeft += missingShift(box.left, box.right, view.left, view.right);
  }
  if (SCROLLABLE.has(overflowY) && scroller.scrollHeight > scroller.clientHeight) {
    scroller.scrollTop += missingShift(box.top, box.bottom, view.top, view.bottom);
  }
}

function isOnScreen({ top, bottom, left, right }: DOMRect): boolean {
  return (
    right > left && bottom > 0 && top < window.innerHeight && right > 0 && left < window.innerWidth
  );
}

export function revealStillFrame(frame: HTMLElement | undefined): HTMLElement | undefined {
  if (!frame) return undefined;
  for (let parent = frame.parentElement; parent; parent = parent.parentElement) {
    if (parent === document.body) break;
    scrollInside(parent, frame);
  }
  return isOnScreen(frame.getBoundingClientRect()) ? frame : undefined;
}
