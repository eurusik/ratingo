export interface Size {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Box extends Point, Size {}

export interface StillView extends Point {
  scale: number;
}

export const RESTING_VIEW: StillView = { scale: 1, x: 0, y: 0 };
const TAP_ZOOM = 2.5;

const MAX_ZOOM = 4;
const MIN_PINCH_ZOOM = 0.7;
const SMALLEST_PULLED_SCALE = 0.85;
const PULL_TO_SMALLEST_PX = 300;
const PULL_TO_CLEAR_PX = 400;

const between = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

const withoutNegativeZero = (value: number) => (value === 0 ? 0 : value);

export function isZoomed({ scale }: StillView): boolean {
  return scale > 1;
}

export function isSameView(a: StillView, b: StillView): boolean {
  return a.scale === b.scale && a.x === b.x && a.y === b.y;
}

export function keepInside(view: StillView, picture: Size, stage: Size): StillView {
  const reachX = Math.max(0, (picture.width * view.scale - stage.width) / 2);
  const reachY = Math.max(0, (picture.height * view.scale - stage.height) / 2);
  return {
    scale: view.scale,
    x: withoutNegativeZero(between(view.x, -reachX, reachX)),
    y: withoutNegativeZero(between(view.y, -reachY, reachY)),
  };
}

function scaleAround(view: StillView, scale: number, from: Point, to: Point): StillView {
  const ratio = scale / view.scale;
  return {
    scale,
    x: to.x - (from.x - view.x) * ratio,
    y: to.y - (from.y - view.y) * ratio,
  };
}

export function pinchView(view: StillView, stretch: number, from: Point, to: Point): StillView {
  const scale = between(view.scale * stretch, MIN_PINCH_ZOOM, MAX_ZOOM);
  return scaleAround(view, scale, from, to);
}

export function tapZoomView(view: StillView, at: Point): StillView {
  return isZoomed(view) ? RESTING_VIEW : scaleAround(view, TAP_ZOOM, at, at);
}

export function settledView(view: StillView, picture: Size, stage: Size): StillView {
  return view.scale <= 1 ? RESTING_VIEW : keepInside(view, picture, stage);
}

export function pulledView(travel: Point): StillView {
  const share = between(travel.y / PULL_TO_SMALLEST_PX, 0, 1);
  return { scale: 1 - share * (1 - SMALLEST_PULLED_SCALE), x: travel.x, y: Math.max(0, travel.y) };
}

export function curtainOpacityAt({ y }: Point): number {
  return 1 - between(y / PULL_TO_CLEAR_PX, 0, 1);
}

export function viewBetween(from: StillView, to: StillView, share: number): StillView {
  const mix = (start: number, end: number) => start + (end - start) * share;
  return { scale: mix(from.scale, to.scale), x: mix(from.x, to.x), y: mix(from.y, to.y) };
}

function centerOf({ x, y, width, height }: Box): Point {
  return { x: x + width / 2, y: y + height / 2 };
}

export function viewOver(target: Box, picture: Size, stage: Box): StillView {
  const from = centerOf(stage);
  const to = centerOf(target);
  return {
    scale: Math.max(target.width / picture.width, target.height / picture.height),
    x: to.x - from.x,
    y: to.y - from.y,
  };
}

export function cropOver(target: Size, picture: Size, { scale }: StillView): Point {
  return {
    x: Math.max(0, (picture.width - target.width / scale) / 2),
    y: Math.max(0, (picture.height - target.height / scale) / 2),
  };
}

export function toTransform({ scale, x, y }: StillView): string {
  return `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
}
