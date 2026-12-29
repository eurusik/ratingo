import {
  heightAboveLine,
  ramp,
  rotateAround,
  type Point,
} from '@/shared/ui/mascot/engine/geometry';
import type { WriteParams } from './write-params';

export const HEAD_PIVOT = { x: 1500, y: 1400 };

export const BREATH_HEIGHT = 10;

const ELBOW = { x: 1010, y: 1800 };

const HEEL = { x: 2440, y: 2600 };

const liftWeight = (y: number) => 1 - ramp(1500, 2250, y);

function weighBody(x: number, y: number) {
  const earL = heightAboveLine(x, y, [845, 830], [1180, 590]);
  const earR = heightAboveLine(x, y, [1600, 530], [1960, 660]);
  return {
    earL: x < 1200 && y < 860 ? ramp(0, 160, earL) : 0,
    earR: x > 1580 && y < 640 ? ramp(0, 150, earR) : 0,
    head: 1 - ramp(1190, 1420, y),
    foot: ramp(2330, 2560, x) * ramp(1985, 2080, y) * (1 - ramp(2480, 2640, y)),
    lift: liftWeight(y),
  };
}

export const bodySkin = {
  weigh: weighBody,
  bend(params: WriteParams, weights: ReturnType<typeof weighBody>, point: Point) {
    rotateAround(point, params.earL * weights.earL, 1010, 710);
    rotateAround(point, params.earR * weights.earR, 1780, 590);
    rotateAround(point, params.foot * weights.foot, HEEL.x, HEEL.y);
    rotateAround(point, params.head * weights.head, HEAD_PIVOT.x, HEAD_PIVOT.y);
    point.y -= BREATH_HEIGHT * params.breath * weights.lift;
  },
};

function weighArm(x: number, y: number) {
  const forearm = ramp(930, 1180 + 220 * ramp(1560, 1850, y), x);
  const belowShoulder = ramp(1400, 1580, y + 1.6 * (x - 1000));
  return { hand: forearm * belowShoulder, lift: liftWeight(y) };
}

export const armSkin = {
  weigh: weighArm,
  bend(params: WriteParams, weights: ReturnType<typeof weighArm>, point: Point) {
    rotateAround(point, params.hand * weights.hand, ELBOW.x, ELBOW.y);
    point.x += params.penX * weights.hand;
    point.y += params.penY * weights.hand - BREATH_HEIGHT * params.breath * weights.lift;
  },
};
