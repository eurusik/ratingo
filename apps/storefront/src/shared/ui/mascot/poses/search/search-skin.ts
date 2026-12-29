import {
  heightAboveLine,
  ramp,
  rotateAround,
  type Point,
} from '@/shared/ui/mascot/engine/geometry';
import type { SearchParams } from './search-params';

export const HEAD_PIVOT = { x: 1720, y: 1290 };

export const BREATH_HEIGHT = 11;

const SHOULDER = { x: 2090, y: 1480 };

const ELBOW = { x: 1380, y: 1560 };

const KNEE = { x: 1960, y: 2130 };

const liftWeight = (y: number) => 1 - ramp(1450, 2150, y);

function weighBody(x: number, y: number) {
  const earL = heightAboveLine(x, y, [1283, 700], [1625, 492]);
  const earR = heightAboveLine(x, y, [1967, 492], [2265, 661]);
  const torch = ramp(2090, 2400, x) * ramp(1240, 1300, y) * (1 - ramp(1900, 1990, y));
  return {
    earL: x < 1640 && y < 720 ? ramp(0, 170, earL) : 0,
    earR: x > 1950 && y < 680 ? ramp(0, 150, earR) : 0,
    head: (1 - ramp(1200, 1420, y)) * (1 - torch),
    torch,
    foot: ramp(2090, 2360, y) * ramp(1640, 1880, x),
    lift: liftWeight(y),
  };
}

export const bodySkin = {
  weigh: weighBody,
  bend(params: SearchParams, weights: ReturnType<typeof weighBody>, point: Point) {
    rotateAround(point, params.earL * weights.earL, 1470, 610);
    rotateAround(point, params.earR * weights.earR, 2110, 570);
    rotateAround(point, params.torch * weights.torch, SHOULDER.x, SHOULDER.y);
    rotateAround(point, params.foot * weights.foot, KNEE.x, KNEE.y);
    rotateAround(point, params.head * weights.head, HEAD_PIVOT.x, HEAD_PIVOT.y);
    point.y -= BREATH_HEIGHT * params.breath * weights.lift;
  },
};

function weighArm(x: number, y: number) {
  return { finger: ramp(1440, 1860, x), lift: liftWeight(y) };
}

export const armSkin = {
  weigh: weighArm,
  bend(params: SearchParams, weights: ReturnType<typeof weighArm>, point: Point) {
    rotateAround(point, params.finger * weights.finger, ELBOW.x, ELBOW.y);
    point.y -= BREATH_HEIGHT * params.breath * weights.lift;
  },
};
