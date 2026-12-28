import {
  heightAboveLine,
  ramp,
  rotateAround,
  type Point,
} from '@/shared/ui/mascot/engine/geometry';
import type { StarParams } from './star-params';

export const HEAD_PIVOT = { x: 1560, y: 1340 };

export const BREATH_HEIGHT = 11;

const SHOULDER = { x: 1960, y: 1410 };

const WRIST = { x: 2350, y: 880 };

const CHEEK_ELBOW = { x: 1290, y: 1700 };

const liftWeight = (y: number) => 1 - ramp(1700, 2560, y);

export const bodyLift = ({ breath, rise }: Pick<StarParams, 'breath' | 'rise'>) =>
  -BREATH_HEIGHT * breath - rise;

function weighBody(x: number, y: number) {
  const earL = heightAboveLine(x, y, [945, 880], [1285, 640]);
  const earR = heightAboveLine(x, y, [1470, 600], [1815, 700]);
  return {
    earL: x < 1300 && y < 900 ? ramp(0, 150, earL) : 0,
    earR: x > 1460 && y < 700 ? ramp(0, 140, earR) : 0,
    head: 1 - ramp(1240, 1440, y),
    lift: liftWeight(y),
  };
}

export const bodySkin = {
  weigh: weighBody,
  bend(params: StarParams, weights: ReturnType<typeof weighBody>, point: Point) {
    rotateAround(point, params.earL * weights.earL, 1115, 760);
    rotateAround(point, params.earR * weights.earR, 1640, 650);
    rotateAround(point, params.head * weights.head, HEAD_PIVOT.x, HEAD_PIVOT.y);
    point.y += bodyLift(params) * weights.lift;
  },
};

function weighWand(x: number, y: number) {
  const alongArm = (x - SHOULDER.x) * 0.59 - (y - SHOULDER.y) * 0.81;
  return { arm: ramp(40, 330, alongArm), wrist: ramp(470, 640, alongArm) };
}

export const wandSkin = {
  weigh: weighWand,
  bend(params: StarParams, weights: ReturnType<typeof weighWand>, point: Point) {
    rotateAround(point, params.wrist * weights.wrist, WRIST.x, WRIST.y);
    rotateAround(point, params.arm * weights.arm, SHOULDER.x, SHOULDER.y);
    point.y += bodyLift(params);
  },
};

function weighCheekArm(_x: number, y: number) {
  return { paw: 1 - ramp(1400, 1690, y) };
}

export const cheekArmSkin = {
  weigh: weighCheekArm,
  bend(params: StarParams, weights: ReturnType<typeof weighCheekArm>, point: Point) {
    rotateAround(point, params.paw * weights.paw, CHEEK_ELBOW.x, CHEEK_ELBOW.y);
    point.y += bodyLift(params);
  },
};
