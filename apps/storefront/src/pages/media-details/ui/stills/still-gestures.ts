import { animateSpring } from '@ratingo/ui/motion';
import { prefersReducedMotion } from '@/shared/lib';
import {
  curtainOpacityAt,
  isSameView,
  isZoomed,
  keepInside,
  pinchView,
  pulledView,
  RESTING_VIEW,
  settledView,
  tapZoomView,
  toTransform,
  viewBetween,
  type Point,
  type Size,
  type StillView,
} from './still-view';

const SLOP_PX = 8;
const TAP_MS = 400;
const SECOND_TAP_MS = 260;
const SECOND_TAP_DISTANCE_PX = 40;
const CLOSING_PULL_PX = 120;
const CLOSING_VELOCITY_PX_PER_MS = 0.5;
const GLIDE_MS = 160;
const SPRING_TRAVEL = 100;
const WHEEL_ZOOM_SPEED = 0.01;
const SETTLED_SLIDE_PX = 1;
const ZOOMED_ATTRIBUTE = 'data-zoomed';

interface Moving {
  last: Point;
  lastTime: number;
  velocity: Point;
}

type Gesture =
  | { kind: 'idle' }
  | { kind: 'ignored' }
  | { kind: 'pressed'; start: Point; startTime: number; canBeTap: boolean }
  | ({ kind: 'pulling'; start: Point } & Moving)
  | ({ kind: 'panning' } & Moving)
  | { kind: 'pinching'; startView: StillView; startDistance: number; startMiddle: Point };

interface StillGesturesOptions {
  scroller: HTMLElement;
  curtain: HTMLElement;
  findPicture: () => HTMLElement | null;
  onTap: () => void;
  onPullStart: () => void;
  onPullEnd: () => void;
  onZoomChange: (isZoomed: boolean) => void;
  onClose: () => void;
}

export interface StillGestures {
  reset: () => void;
  detach: () => void;
}

const pointOf = ({ clientX, clientY }: Touch | MouseEvent): Point => ({ x: clientX, y: clientY });

const distanceBetween = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

const middleOf = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function movedTo(moving: Moving, point: Point, time: number): Moving {
  const elapsed = Math.max(time - moving.lastTime, 1);
  return {
    last: point,
    lastTime: time,
    velocity: {
      x: (point.x - moving.last.x) / elapsed,
      y: (point.y - moving.last.y) / elapsed,
    },
  };
}

export function attachStillGestures({
  scroller,
  curtain,
  findPicture,
  onTap,
  onPullStart,
  onPullEnd,
  onZoomChange,
  onClose,
}: StillGesturesOptions): StillGestures {
  let gesture: Gesture = { kind: 'idle' };
  let view = RESTING_VIEW;
  let picture: HTMLElement | null = null;
  let cancelSpring: (() => void) | null = null;
  let lastTap: { at: Point; time: number } | null = null;
  let singleTap: ReturnType<typeof setTimeout> | undefined;
  let mousePan: Moving | null = null;

  const sizeOf = (element: HTMLElement): Size => ({
    width: element.offsetWidth,
    height: element.offsetHeight,
  });

  const fromCenter = (point: Point): Point => {
    const box = scroller.getBoundingClientRect();
    return { x: point.x - box.left - box.width / 2, y: point.y - box.top - box.height / 2 };
  };

  const render = (next: StillView) => {
    const wasZoomed = isZoomed(view);
    view = next;
    if (picture) picture.style.transform = next === RESTING_VIEW ? '' : toTransform(next);
    if (wasZoomed === isZoomed(next)) return;
    scroller.toggleAttribute(ZOOMED_ATTRIBUTE, isZoomed(next));
    onZoomChange(isZoomed(next));
  };

  const stopSpring = () => {
    cancelSpring?.();
    cancelSpring = null;
  };

  const springTo = (target: StillView) => {
    stopSpring();
    const from = view;
    const dimmed = curtain.style.opacity === '' ? 1 : Number(curtain.style.opacity);
    const finish = () => {
      cancelSpring = null;
      render(target);
      curtain.style.opacity = '';
    };
    if (prefersReducedMotion()) {
      finish();
      return;
    }
    cancelSpring = animateSpring(
      0,
      SPRING_TRAVEL,
      0,
      (travelled) => {
        const share = travelled / SPRING_TRAVEL;
        render(viewBetween(from, target, share));
        if (dimmed < 1) curtain.style.opacity = String(dimmed + (1 - dimmed) * share);
      },
      finish,
    );
  };

  const takePicture = () => {
    stopSpring();
    picture = findPicture();
  };

  const settle = (glide: Point = { x: 0, y: 0 }) => {
    if (!picture) return;
    const glided = { ...view, x: view.x + glide.x * GLIDE_MS, y: view.y + glide.y * GLIDE_MS };
    const target = settledView(glided, sizeOf(picture), sizeOf(scroller));
    if (curtain.style.opacity !== '' || !isSameView(view, target)) springTo(target);
  };

  const zoomAt = (point: Point) => {
    takePicture();
    if (!picture) return;
    const zoomed = tapZoomView(view, fromCenter(point));
    springTo(settledView(zoomed, sizeOf(picture), sizeOf(scroller)));
  };

  const pan = (moving: Moving, point: Point) => {
    if (!picture) return;
    const moved = {
      ...view,
      x: view.x + point.x - moving.last.x,
      y: view.y + point.y - moving.last.y,
    };
    render(keepInside(moved, sizeOf(picture), sizeOf(scroller)));
  };

  const isBetweenSlides = () => {
    const slideWidth = Math.max(scroller.getBoundingClientRect().width, 1);
    const nearestSlide = Math.round(scroller.scrollLeft / slideWidth) * slideWidth;
    return Math.abs(scroller.scrollLeft - nearestSlide) > SETTLED_SLIDE_PX;
  };

  const abandonPull = () => {
    onPullEnd();
    springTo(RESTING_VIEW);
  };

  const startPinch = (first: Touch, second: Touch) => {
    if (gesture.kind === 'pulling') onPullEnd();
    takePicture();
    clearTimeout(singleTap);
    lastTap = null;
    gesture = {
      kind: 'pinching',
      startView: view,
      startDistance: Math.max(distanceBetween(pointOf(first), pointOf(second)), 1),
      startMiddle: fromCenter(middleOf(pointOf(first), pointOf(second))),
    };
  };

  const onTouchStart = ({ target, touches, timeStamp }: TouchEvent) => {
    const [first, second] = touches;
    if (target instanceof Element && target.closest('button')) {
      gesture = { kind: 'ignored' };
      return;
    }
    if (first && second) {
      if (touches.length === 2 && !isBetweenSlides()) startPinch(first, second);
      else gesture = { kind: 'ignored' };
      return;
    }
    if (!first) return;
    takePicture();
    const start = pointOf(first);
    gesture = { kind: 'pressed', start, startTime: timeStamp, canBeTap: !isBetweenSlides() };
  };

  const leavePress = (start: Point, point: Point, time: number): Gesture => {
    const moving: Moving = { last: point, lastTime: time, velocity: { x: 0, y: 0 } };
    if (isZoomed(view)) return { kind: 'panning', ...moving };
    const across = Math.abs(point.x - start.x);
    if (isBetweenSlides() || point.y - start.y <= across) return { kind: 'ignored' };
    onPullStart();
    return { kind: 'pulling', start: point, ...moving };
  };

  const onTouchMove = (event: TouchEvent) => {
    const [first, second] = event.touches;
    if (!first) return;
    const point = pointOf(first);
    if (gesture.kind === 'pressed') {
      if (distanceBetween(gesture.start, point) < SLOP_PX) return;
      gesture = leavePress(gesture.start, point, event.timeStamp);
    }
    if (gesture.kind === 'idle' || gesture.kind === 'ignored') return;
    if (event.cancelable) event.preventDefault();
    if (gesture.kind === 'pinching') {
      if (!second) return;
      const { startView, startDistance, startMiddle } = gesture;
      const stretch = distanceBetween(point, pointOf(second)) / startDistance;
      const middle = fromCenter(middleOf(point, pointOf(second)));
      render(pinchView(startView, stretch, startMiddle, middle));
      return;
    }
    if (gesture.kind === 'panning') {
      pan(gesture, point);
      gesture = { ...gesture, ...movedTo(gesture, point, event.timeStamp) };
      return;
    }
    if (gesture.kind !== 'pulling') return;
    gesture = { ...gesture, ...movedTo(gesture, point, event.timeStamp) };
    const pulled = pulledView({ x: point.x - gesture.start.x, y: point.y - gesture.start.y });
    render(pulled);
    curtain.style.opacity = String(curtainOpacityAt(pulled));
  };

  const tap = (at: Point, time: number) => {
    const isSecond =
      lastTap !== null &&
      time - lastTap.time < SECOND_TAP_MS &&
      distanceBetween(lastTap.at, at) < SECOND_TAP_DISTANCE_PX;
    clearTimeout(singleTap);
    if (isSecond) {
      lastTap = null;
      zoomAt(at);
      return;
    }
    lastTap = { at, time };
    singleTap = setTimeout(onTap, SECOND_TAP_MS);
  };

  const onTouchEnd = (event: TouchEvent) => {
    const [remaining] = event.touches;
    const ended = gesture;
    gesture = remaining ? { kind: 'ignored' } : { kind: 'idle' };
    if (ended.kind === 'pinching') {
      settle();
      return;
    }
    if (ended.kind === 'panning') {
      settle(ended.velocity);
      return;
    }
    if (ended.kind === 'pulling') {
      if (view.y > CLOSING_PULL_PX || ended.velocity.y > CLOSING_VELOCITY_PX_PER_MS) onClose();
      else abandonPull();
      return;
    }
    if (!remaining) settle();
    if (ended.kind !== 'pressed') return;
    if (ended.canBeTap && event.timeStamp - ended.startTime < TAP_MS) {
      if (event.cancelable) event.preventDefault();
      tap(ended.start, event.timeStamp);
    }
  };

  const onTouchCancel = () => {
    const cancelled = gesture;
    gesture = { kind: 'idle' };
    if (cancelled.kind === 'pulling') abandonPull();
    else settle();
  };

  const onDoubleClick = (event: MouseEvent) => zoomAt(pointOf(event));

  const onClick = ({ target, pointerType }: PointerEvent) => {
    const isOutside = target instanceof Node && !findPicture()?.contains(target);
    if (pointerType === 'mouse' && isOutside && !isZoomed(view)) onClose();
  };

  const onWheel = (event: WheelEvent) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    takePicture();
    if (!picture) return;
    const at = fromCenter(pointOf(event));
    const zoomed = pinchView(view, Math.exp(-event.deltaY * WHEEL_ZOOM_SPEED), at, at);
    render(settledView(zoomed, sizeOf(picture), sizeOf(scroller)));
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || !isZoomed(view)) return;
    takePicture();
    mousePan = { last: pointOf(event), lastTime: event.timeStamp, velocity: { x: 0, y: 0 } };
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!mousePan) return;
    pan(mousePan, pointOf(event));
    mousePan = movedTo(mousePan, pointOf(event), event.timeStamp);
  };

  const onPointerUp = () => {
    mousePan = null;
  };

  scroller.addEventListener('touchstart', onTouchStart, { passive: true });
  scroller.addEventListener('touchmove', onTouchMove, { passive: false });
  scroller.addEventListener('touchend', onTouchEnd);
  scroller.addEventListener('touchcancel', onTouchCancel);
  scroller.addEventListener('click', onClick);
  scroller.addEventListener('dblclick', onDoubleClick);
  scroller.addEventListener('wheel', onWheel, { passive: false });
  scroller.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);

  return {
    reset() {
      stopSpring();
      gesture = { kind: 'idle' };
      render(RESTING_VIEW);
      curtain.style.opacity = '';
      picture = null;
    },
    detach() {
      stopSpring();
      clearTimeout(singleTap);
      scroller.removeEventListener('touchstart', onTouchStart);
      scroller.removeEventListener('touchmove', onTouchMove);
      scroller.removeEventListener('touchend', onTouchEnd);
      scroller.removeEventListener('touchcancel', onTouchCancel);
      scroller.removeEventListener('click', onClick);
      scroller.removeEventListener('dblclick', onDoubleClick);
      scroller.removeEventListener('wheel', onWheel);
      scroller.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    },
  };
}
