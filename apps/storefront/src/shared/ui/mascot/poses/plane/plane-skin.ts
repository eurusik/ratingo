import {
  heightAboveLine,
  ramp,
  rotateAround,
  type Point,
} from '@/shared/ui/mascot/engine/geometry';
import type { PlaneParams } from './plane-params';

export const HEAD_PIVOT = { x: 1500, y: 1300 };

export const BREATH_HEIGHT = 11;

const liftWeight = (y: number) => 1 - ramp(1450, 1950, y);

function weighBody(x: number, y: number) {
  const earL = heightAboveLine(x, y, [830, 860], [1150, 590]);
  const earR = heightAboveLine(x, y, [1490, 490], [1830, 590]);
  return {
    earL: x < 1150 && y < 870 ? ramp(0, 150, earL) : 0,
    earR: x > 1490 && x < 1840 && y < 590 ? ramp(0, 140, earR) : 0,
    head: 1 - ramp(1180, 1400, y),
    lift: liftWeight(y),
  };
}

export const bodySkin = {
  weigh: weighBody,
  bend(params: PlaneParams, weights: ReturnType<typeof weighBody>, point: Point) {
    rotateAround(point, params.earL * weights.earL, 985, 730);
    rotateAround(point, params.earR * weights.earR, 1665, 510);
    rotateAround(point, params.head * weights.head, HEAD_PIVOT.x, HEAD_PIVOT.y);
    point.y -= BREATH_HEIGHT * params.breath * weights.lift;
  },
};
