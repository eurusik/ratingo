import {
  heightAboveLine,
  ramp,
  rotateAround,
  type Point,
} from '@/shared/ui/mascot/engine/geometry';
import type { DreamParams } from './dream-params';

export const HEAD_PIVOT = { x: 1620, y: 1220 };

export const BREATH_HEIGHT = 13;

const TICKET = { x: 1830, y: 1400 };

const liftWeight = (y: number) => 1 - ramp(1650, 2350, y);

const leanWeight = (y: number) => 1 - ramp(1100, 2640, y);

function weighBody(x: number, y: number) {
  const earL = heightAboveLine(x, y, [935, 690], [1265, 435]);
  const earR = heightAboveLine(x, y, [1575, 320], [1905, 420]);
  return {
    earL: x < 1290 && y < 720 ? ramp(0, 160, earL) : 0,
    earR: x > 1550 && y < 420 ? ramp(0, 150, earR) : 0,
    head: 1 - ramp(980, 1230, y),
    lift: liftWeight(y),
    lean: leanWeight(y),
  };
}

export const bodySkin = {
  weigh: weighBody,
  bend(params: DreamParams, weights: ReturnType<typeof weighBody>, point: Point) {
    rotateAround(point, params.earL * weights.earL, 1100, 560);
    rotateAround(point, params.earR * weights.earR, 1740, 370);
    rotateAround(point, params.head * weights.head, HEAD_PIVOT.x, HEAD_PIVOT.y);
    point.x += params.lean * weights.lean;
    point.y -= BREATH_HEIGHT * params.breath * weights.lift;
  },
};

function weighHug(x: number, y: number) {
  const forearm = ramp(1090, 1340 + 260 * ramp(1480, 1750, y), x);
  return { hug: forearm, lift: liftWeight(y), lean: leanWeight(y) };
}

export const hugSkin = {
  weigh: weighHug,
  bend(params: DreamParams, weights: ReturnType<typeof weighHug>, point: Point) {
    rotateAround(point, params.tilt * weights.hug, TICKET.x, TICKET.y);
    point.x += params.lean * weights.lean;
    point.y -= params.hug * weights.hug + BREATH_HEIGHT * params.breath * weights.lift;
  },
};
