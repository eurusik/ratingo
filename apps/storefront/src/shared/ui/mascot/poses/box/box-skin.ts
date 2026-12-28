import {
  heightAboveLine,
  ramp,
  rotateAround,
  type Point,
} from '@/shared/ui/mascot/engine/geometry';
import type { BoxParams } from './box-params';

export const HEAD_PIVOT = { x: 1620, y: 1330 };

export const ELBOW = { x: 1060, y: 1690 };

export const BREATH_HEIGHT = 11;

const liftWeight = (y: number) => 1 - ramp(1340, 1760, y);

export const ARM_LIFT = 0.5;

function weighBody(x: number, y: number) {
  const earL = heightAboveLine(x, y, [1090, 560], [1450, 390]);
  const earR = heightAboveLine(x, y, [1890, 480], [2120, 700]);
  return {
    earL: x < 1470 && y < 600 ? ramp(0, 170, earL) : 0,
    earR: x > 1870 && y < 720 ? ramp(0, 150, earR) : 0,
    head: 1 - ramp(1200, 1400, y),
    lift: liftWeight(y),
  };
}

export const bodySkin = {
  weigh: weighBody,
  bend(params: BoxParams, weights: ReturnType<typeof weighBody>, point: Point) {
    rotateAround(point, params.earL * weights.earL, 1270, 480);
    rotateAround(point, params.earR * weights.earR, 2010, 590);
    rotateAround(point, params.head * weights.head, HEAD_PIVOT.x, HEAD_PIVOT.y);
    point.y -= BREATH_HEIGHT * params.breath * weights.lift;
  },
};

function weighArm(x: number, y: number) {
  return { hand: ramp(930, 1290 + 180 * ramp(1600, 1850, y), x), lift: liftWeight(y) };
}

export const armSkin = {
  weigh: weighArm,
  bend(params: BoxParams, weights: ReturnType<typeof weighArm>, point: Point) {
    rotateAround(point, params.reach * weights.hand, ELBOW.x, ELBOW.y);
    point.x += params.handX * weights.hand;
    point.y += params.handY * weights.hand;
    point.y -= BREATH_HEIGHT * ARM_LIFT * params.breath * weights.lift;
  },
};
