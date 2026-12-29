import {
  heightAboveLine,
  ramp,
  rotateAround,
  type Point,
} from '@/shared/ui/mascot/engine/geometry';
import type { StampParams } from './stamp-params';

export const HEAD_PIVOT = { x: 1540, y: 1150 };

export const BREATH_HEIGHT = 11;

const liftWeight = (y: number) => 1 - ramp(1450, 2050, y);

function weighBody(x: number, y: number) {
  const earL = heightAboveLine(x, y, [970, 570], [1250, 340]);
  const earR = heightAboveLine(x, y, [1560, 300], [1870, 400]);
  return {
    earL: x < 1275 && y < 575 ? ramp(0, 150, earL) : 0,
    earR: x > 1540 && x < 1890 && y < 410 ? ramp(0, 130, earR) : 0,
    head: 1 - ramp(990, 1190, y),
    lift: liftWeight(y),
  };
}

export const bodySkin = {
  weigh: weighBody,
  bend(params: StampParams, weights: ReturnType<typeof weighBody>, point: Point) {
    rotateAround(point, params.earL * weights.earL, 1100, 470);
    rotateAround(point, params.earR * weights.earR, 1720, 340);
    rotateAround(point, params.head * weights.head, HEAD_PIVOT.x, HEAD_PIVOT.y);
    point.y -= BREATH_HEIGHT * params.breath * weights.lift;
  },
};
