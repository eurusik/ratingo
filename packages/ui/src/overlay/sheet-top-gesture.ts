import { startManualScrollHandoff, type ManualScrollHandoff } from './manual-scroll-handoff';
import { startSheetPullDown, type SheetPullDown } from './sheet-pull-down';

const DIRECTION_THRESHOLD_PX = 3;
const SCREEN_EDGE_PX = 30;

interface TouchPoint {
  clientX: number;
  clientY: number;
}

function startsAtScreenEdge({ clientX }: TouchPoint): boolean {
  return clientX < SCREEN_EDGE_PX || clientX > window.innerWidth - SCREEN_EDGE_PX;
}

export interface SheetTopGesture {
  move(event: TouchEvent): void;
  end(): void;
  cancel(): void;
}

export function startSheetTopGesture(
  scroller: HTMLElement,
  body: HTMLElement | null,
  start: TouchPoint,
  onDismiss: () => void,
): SheetTopGesture {
  const startY = start.clientY;
  const mayBeSystemSwipe = startsAtScreenEdge(start);
  let isSystemSwipe = false;
  let pullDown: SheetPullDown | null = null;
  let scroll: ManualScrollHandoff | null = null;

  return {
    move(event) {
      const touch = event.touches[0];
      if (!touch || isSystemSwipe) return;
      if (!pullDown && !scroll) {
        const travel = touch.clientY - startY;
        isSystemSwipe =
          mayBeSystemSwipe && Math.abs(touch.clientX - start.clientX) > Math.abs(travel);
        if (isSystemSwipe) return;
        if (Math.abs(travel) < DIRECTION_THRESHOLD_PX) {
          if (event.cancelable) event.preventDefault();
          return;
        }
        if (travel > 0) pullDown = startSheetPullDown(scroller, startY, onDismiss);
        else if (body) scroll = startManualScrollHandoff(body, startY);
      }
      if (pullDown) {
        pullDown.move(event);
        return;
      }
      if (scroll) {
        if (event.cancelable) event.preventDefault();
        scroll.move(touch.clientY);
      }
    },
    end() {
      pullDown?.end();
      scroll?.end();
    },
    cancel() {
      pullDown?.cancel();
      scroll?.cancel();
    },
  };
}
