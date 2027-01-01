import { cancelPress, touchPressOf, type TouchPress } from './cancel-press-on-drag';

const STILL_MOVING_MS = 100;
const CLICK_AFTER_TOUCH_MS = 400;
const STAYS_IN_PLACE = new Set(['fixed', 'sticky']);
const PASSIVE_CAPTURE = { capture: true, passive: true } as const;

function liesOnMovingSurface(target: Element, isMoving: (node: Node) => boolean): boolean {
  for (let element: Element | null = target; element; element = element.parentElement) {
    if (isMoving(element)) return true;
    if (STAYS_IN_PLACE.has(getComputedStyle(element).position)) return false;
  }
  return isMoving(target.ownerDocument);
}

export function letTouchStopScroll(): () => void {
  const movedByTouchAt = new WeakMap<Node, number>();
  let isTouching = false;
  let onlyStopsScroll = false;
  let press: TouchPress | null = null;
  let ignoresClickUntil = 0;

  const isMoving = (node: Node) =>
    performance.now() - (movedByTouchAt.get(node) ?? -Infinity) < STILL_MOVING_MS;

  const onScroll = ({ target }: Event) => {
    if (target instanceof Node && (isTouching || isMoving(target))) {
      movedByTouchAt.set(target, performance.now());
    }
  };

  const onPointerDown = (event: PointerEvent) => {
    press = touchPressOf(event) ?? press;
  };

  const onTouchStart = ({ target }: TouchEvent) => {
    isTouching = true;
    ignoresClickUntil = 0;
    onlyStopsScroll = target instanceof Element && liesOnMovingSurface(target, isMoving);
  };

  const onTouchEnd = ({ touches }: TouchEvent) => {
    isTouching = touches.length > 0;
    if (onlyStopsScroll) {
      ignoresClickUntil = performance.now() + CLICK_AFTER_TOUCH_MS;
      if (press) cancelPress(press);
    }
    onlyStopsScroll = false;
    press = null;
  };

  const onClick = (event: MouseEvent) => {
    if (performance.now() >= ignoresClickUntil) return;
    ignoresClickUntil = 0;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  window.addEventListener('scroll', onScroll, PASSIVE_CAPTURE);
  window.addEventListener('pointerdown', onPointerDown, PASSIVE_CAPTURE);
  window.addEventListener('touchstart', onTouchStart, PASSIVE_CAPTURE);
  window.addEventListener('touchend', onTouchEnd, PASSIVE_CAPTURE);
  window.addEventListener('touchcancel', onTouchEnd, PASSIVE_CAPTURE);
  window.addEventListener('click', onClick, { capture: true });
  return () => {
    window.removeEventListener('scroll', onScroll, PASSIVE_CAPTURE);
    window.removeEventListener('pointerdown', onPointerDown, PASSIVE_CAPTURE);
    window.removeEventListener('touchstart', onTouchStart, PASSIVE_CAPTURE);
    window.removeEventListener('touchend', onTouchEnd, PASSIVE_CAPTURE);
    window.removeEventListener('touchcancel', onTouchEnd, PASSIVE_CAPTURE);
    window.removeEventListener('click', onClick, { capture: true });
  };
}
