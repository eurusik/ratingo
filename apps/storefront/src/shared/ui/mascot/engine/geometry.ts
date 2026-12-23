export interface Point {
  x: number;
  y: number;
}

export type Vertex = readonly [x: number, y: number];

export function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}

export function ramp(from: number, to: number, value: number): number {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}

export function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

export function mixVertex(from: Vertex, to: Vertex, t: number): Vertex {
  return [lerp(from[0], to[0], t), lerp(from[1], to[1], t)];
}

export interface Spot {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  softness: number;
}

export function spotWeight(x: number, y: number, { cx, cy, rx, ry, softness }: Spot): number {
  return 1 - ramp(1, 1 + softness, Math.hypot((x - cx) / rx, (y - cy) / ry));
}

export function heightAboveLine(x: number, y: number, [x1, y1]: Vertex, [x2, y2]: Vertex): number {
  return ((y1 - y) * (x2 - x1) + (x - x1) * (y2 - y1)) / Math.hypot(x2 - x1, y2 - y1);
}

export function isInside(x: number, y: number, polygon: readonly Vertex[]): boolean {
  return polygon.reduce((isIn, [ax, ay], index) => {
    const [bx, by] = polygon[(index + 1) % polygon.length];
    const isCrossing = ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax;
    return isCrossing ? !isIn : isIn;
  }, false);
}

export function rotateAround(point: Point, degrees: number, cx: number, cy: number): void {
  if (!degrees) return;
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const x = point.x - cx;
  const y = point.y - cy;
  point.x = cx + x * cos - y * sin;
  point.y = cy + x * sin + y * cos;
}

export function formatVertex([x, y]: Vertex): string {
  return `${x.toFixed(1)} ${y.toFixed(1)}`;
}
