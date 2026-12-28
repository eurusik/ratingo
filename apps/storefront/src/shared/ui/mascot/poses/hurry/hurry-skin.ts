import {
  heightAboveLine,
  ramp,
  rotateAround,
  type Point,
} from '@/shared/ui/mascot/engine/geometry';
import type { HurryParams } from './hurry-params';

export const HEAD_PIVOT = { x: 1540, y: 1290 };

export const CARRY_HEIGHT = 16;

function weighBody(x: number, y: number) {
  const earL = heightAboveLine(x, y, [954, 756], [1237, 473]);
  const earR = heightAboveLine(x, y, [1566, 402], [1881, 516]);
  const forearm =
    ramp(1320, 1630, x) *
    (1 - ramp(1965, 2060, x)) *
    ramp(1360, 1500, y) *
    (1 - ramp(1815, 1880, y));
  return {
    earL: x < 1250 && y < 780 ? ramp(0, 170, earL) : 0,
    earR: x > 1550 && x < 1900 && y < 530 ? ramp(0, 150, earR) : 0,
    head: 1 - ramp(1190, 1400, y),
    forearm,
  };
}

export const bodySkin = {
  weigh: weighBody,
  bend(params: HurryParams, weights: ReturnType<typeof weighBody>, point: Point) {
    rotateAround(point, params.earL * weights.earL, 1100, 610);
    rotateAround(point, params.earR * weights.earR, 1730, 460);
    rotateAround(point, params.head * weights.head, HEAD_PIVOT.x, HEAD_PIVOT.y);
    point.y -= CARRY_HEIGHT * params.carry * weights.forearm;
  },
};
