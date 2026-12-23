import {
  heightAboveLine,
  ramp,
  rotateAround,
  spotWeight,
  type Point,
} from '@/shared/ui/mascot/engine/geometry';
import type { CuriousParams } from './curious-params';

const FACE_TILT = { cos: 0.934, sin: 0.358 };

const COLLAR_POINT = { x: 1630.4, y: 1321.3 };

function faceFrontWeight(x: number, y: number): number {
  const across = (x - 1768) * FACE_TILT.cos + (y - 1062) * FACE_TILT.sin;
  const down = (y - 1062) * FACE_TILT.cos - (x - 1768) * FACE_TILT.sin;
  const oval = 1 - ramp(1, 1.36, Math.hypot(across / 400, down / (down < 0 ? 345 : 300)));
  const isCollarPoint = Math.hypot(x - COLLAR_POINT.x, y - COLLAR_POINT.y) < 1;
  if (isCollarPoint) return oval;
  return oval * (1 - (1 - ramp(1640.95, 1641.2, x)) * ramp(1255, 1275, y));
}

function bucketRimWeight(x: number, y: number): number {
  const top = 90 * (1 - ramp(1890, 1985, x));
  const paw = spotWeight(x, y, { cx: 1985, cy: 1740, rx: 150, ry: 185, softness: 0.35 });
  const knuckles =
    spotWeight(x, y, { cx: 2125, cy: 1690, rx: 92, ry: 48, softness: 0.5 }) *
    (1 - ramp(-40, -8, heightAboveLine(x, y, [2193, 1598], [2262, 1740])));
  return Math.max(paw, knuckles) * ramp(1495 + top, 1575 + top, y);
}

function headWeight(x: number, y: number): number {
  const jaw = x < 1700 ? 1180 + (Math.max(x, 1000) - 1140) * 0.536 : 1490;
  const shoulders = Math.max(ramp(1260, 1080, x), ramp(2040, 2125, x));
  const besideNeck = y < jaw ? 1 : ramp(790, 980, x);
  const head = (1 - ramp(jaw, 1680 + 290 * shoulders, y)) * besideNeck;
  const hand =
    spotWeight(x, y, { cx: 1470, cy: 1430, rx: 190, ry: 190, softness: x < 1470 ? 1.6 : 0.6 }) *
    (1 - ramp(1610, 1692, y));
  return Math.max(head * (1 - bucketRimWeight(x, y)), hand);
}

function weigh(x: number, y: number) {
  const earL = heightAboveLine(x, y, [1270, 660], [1690, 540]);
  const earR = heightAboveLine(x, y, [2090, 690], [2310, 1040]);
  const tailRoot = spotWeight(x, y, { cx: 850, cy: 2260, rx: 240, ry: 260, softness: 0.6 });
  return {
    front: faceFrontWeight(x, y),
    earL: x < 1720 ? ramp(0, 170, earL) : 0,
    earR: x > 2050 && y < 1060 ? ramp(0, 150, earR) : 0,
    head: headWeight(x, y),
    tail: ramp(860, 380, x) * (1 - tailRoot),
    left: spotWeight(x, y, { cx: 890, cy: 1650, rx: 130, ry: 160, softness: 1 }),
    right: spotWeight(x, y, { cx: 2290, cy: 1760, rx: 120, ry: 140, softness: 1 }),
  };
}

export const headLift = ({ lean, breath }: CuriousParams) => 38 * lean - 11 * breath;

export const NOD_DEPTH = 52;

export const HEAD_PIVOT = { x: 1700, y: 1500 };

export const skin = {
  weigh,
  bend(params: CuriousParams, weights: ReturnType<typeof weigh>, point: Point) {
    rotateAround(point, params.earL * weights.earL, 1480, 600);
    rotateAround(point, params.earR * weights.earR, 2200, 865);
    point.y += NOD_DEPTH * params.nod * weights.front;
    rotateAround(point, params.head * weights.head, HEAD_PIVOT.x, HEAD_PIVOT.y);
    rotateAround(point, params.tail * weights.tail, 860, 1980);
    point.y += headLift(params) * weights.head;
    point.x += 9 * params.breath * (weights.right - weights.left);
  },
};
