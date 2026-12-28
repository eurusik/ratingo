import {
  lerp,
  mixVertex,
  ramp,
  rotateAround,
  type Vertex,
} from '@/shared/ui/mascot/engine/geometry';
import { THROW_ARM_DRAWINGS } from './arm-drawings';
import type { WristPlace } from './drawn-arm';
import { THROW_ARM } from './plane-params';

export interface PlanePlace {
  x: number;
  y: number;
  turn: number;
  size: number;
  roll: number;
}

const ROUTE: readonly Vertex[] = [
  [2960, 400],
  [3060, 130],
  [2790, -50],
  [2300, -80],
  [1810, 70],
  [1570, 480],
  [1880, 850],
  [2400, 910],
  [2840, 1120],
  [2990, 1560],
  [2860, 2020],
  [2530, 2330],
  [2150, 2478],
];

const PLANE_MIDDLE: Vertex = [2590, 560];
const AIMING: WristPlace = THROW_ARM_DRAWINGS[THROW_ARM.aiming];
const THINNEST = 0.08;
const ROUTE_SAMPLES = 160;
const NOSE_ANGLE = -27;
const LANDED_TURN = 172;
const FLYING_SIZE = 0.6;
const LANDED_SIZE = 0.74;

function smoothPoint(points: readonly Vertex[], progress: number): Vertex {
  const last = points.length - 1;
  const at = Math.min(last - 1e-6, Math.max(0, progress * last));
  const index = Math.floor(at);
  const t = at - index;
  const pick = (offset: number) => points[Math.min(last, Math.max(0, index + offset))];
  const [before, from, to, after] = [pick(-1), pick(0), pick(1), pick(2)];
  const along = (axis: 0 | 1) =>
    0.5 *
    (2 * from[axis] +
      (to[axis] - before[axis]) * t +
      (2 * before[axis] - 5 * from[axis] + 4 * to[axis] - after[axis]) * t * t +
      (3 * from[axis] - before[axis] - 3 * to[axis] + after[axis]) * t ** 3);
  return [along(0), along(1)];
}

function evenlyPaced(route: readonly Vertex[]): (progress: number) => Vertex {
  const points = Array.from({ length: ROUTE_SAMPLES + 1 }, (_, index) =>
    smoothPoint(route, index / ROUTE_SAMPLES),
  );
  const passed = [0];
  for (let index = 1; index < points.length; index++) {
    const [fromX, fromY] = points[index - 1];
    const [x, y] = points[index];
    passed.push(passed[index - 1] + Math.hypot(x - fromX, y - fromY));
  }
  return (progress) => {
    const target = Math.min(1, Math.max(0, progress)) * passed[ROUTE_SAMPLES];
    const next = Math.max(
      1,
      passed.findIndex((distance) => distance >= target),
    );
    const share = (target - passed[next - 1]) / (passed[next] - passed[next - 1] || 1);
    return mixVertex(points[next - 1], points[next], share);
  };
}

const shortestTurn = (from: number, to: number) => ((to - from + 540) % 360) - 180;

export function carryPlane({ wrist, hand }: WristPlace): PlanePlace {
  const turn = hand - AIMING.hand;
  const middle = { x: PLANE_MIDDLE[0], y: PLANE_MIDDLE[1] };
  rotateAround(middle, turn, AIMING.wrist[0], AIMING.wrist[1]);
  return {
    x: middle.x + wrist[0] - AIMING.wrist[0],
    y: middle.y + wrist[1] - AIMING.wrist[1],
    turn,
    size: 1,
    roll: 1,
  };
}

function flyAlong(
  pointAt: (progress: number) => Vertex,
  startTurn: number,
  flight: number,
): PlanePlace {
  const [x, y] = pointAt(flight);
  const [behindX, behindY] = pointAt(Math.max(0, flight - 0.012));
  const [aheadX, aheadY] = pointAt(Math.min(1, flight + 0.012));
  const heading = (Math.atan2(aheadY - behindY, aheadX - behindX) * 180) / Math.PI - NOSE_ANGLE;
  const taking = 1 - ramp(0, 0.1, flight);
  const landing = ramp(0.86, 1, flight);
  const landedTurn = LANDED_TURN - NOSE_ANGLE;
  return {
    x,
    y,
    turn:
      heading +
      shortestTurn(heading, startTurn) * taking +
      shortestTurn(heading, landedTurn) * landing,
    size: lerp(lerp(1, FLYING_SIZE, ramp(0, 0.3, flight)), LANDED_SIZE, ramp(0.7, 1, flight)),
    roll: 1 - 2 * ramp(0.58, 0.72, flight),
  };
}

export function planFlight(start: PlanePlace): (flight: number) => PlanePlace {
  const pointAt = evenlyPaced([[start.x, start.y], ...ROUTE]);
  return (flight) => flyAlong(pointAt, start.turn, flight);
}

export function planeTransform({ x, y, turn, size, roll }: PlanePlace): string {
  const flatness = Math.abs(roll) < THINNEST ? THINNEST : roll;
  return [
    `translate(${x.toFixed(1)} ${y.toFixed(1)})`,
    `rotate(${(turn + NOSE_ANGLE).toFixed(2)})`,
    `scale(${size.toFixed(3)} ${(size * flatness).toFixed(3)})`,
    `rotate(${-NOSE_ANGLE})`,
    `translate(${-PLANE_MIDDLE[0]} ${-PLANE_MIDDLE[1]})`,
  ].join(' ');
}
