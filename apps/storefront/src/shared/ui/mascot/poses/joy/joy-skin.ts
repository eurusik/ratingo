import {
  heightAboveLine,
  ramp,
  rotateAround,
  spotWeight,
  type Point,
} from '@/shared/ui/mascot/engine/geometry';
import type { JoyParams } from './joy-params';

const HEAD_PIVOT = { x: 1600, y: 1500 };

const BREATH_HEIGHT = 11;

const JAW_DROP = 62;

const LEFT_ARM = {
  shoulder: { x: 1130, y: 1560 },
  wrist: { x: 700, y: 1060 },
  direction: { x: -0.626, y: -0.78 },
};

const RIGHT_ARM = {
  shoulder: { x: 2130, y: 1560 },
  wrist: { x: 2470, y: 1070 },
  direction: { x: 0.51, y: -0.86 },
};

const headWeight = (y: number) => 1 - ramp(1390, 1720, y);

const liftWeight = (y: number) => 1 - ramp(1450, 2150, y);

function jawWeight(x: number, y: number): number {
  const chin = spotWeight(x, y, { cx: 1690, cy: 1290, rx: 160, ry: 90, softness: 0.9 });
  return chin * ramp(1120, 1330, y);
}

function weighBody(x: number, y: number) {
  const earL = heightAboveLine(x, y, [960, 850], [1310, 570]);
  const earR = heightAboveLine(x, y, [1690, 500], [2030, 680]);
  return {
    earL: x < 1320 && y < 860 ? ramp(0, 170, earL) : 0,
    earR: x > 1690 && x < 2100 && y < 700 ? ramp(0, 150, earR) : 0,
    head: headWeight(y),
    jaw: jawWeight(x, y),
    lift: liftWeight(y),
  };
}

export const bodySkin = {
  weigh: weighBody,
  bend(params: JoyParams, weights: ReturnType<typeof weighBody>, point: Point) {
    point.y += JAW_DROP * params.laugh * weights.jaw;
    rotateAround(point, params.earL * weights.earL, 1130, 710);
    rotateAround(point, params.earR * weights.earR, 1860, 590);
    rotateAround(point, params.head * weights.head, HEAD_PIVOT.x, HEAD_PIVOT.y);
    point.y -= BREATH_HEIGHT * params.breath * weights.lift;
  },
};

function weighArm(x: number, y: number) {
  const isLeft = x < 1600;
  const { shoulder, direction } = isLeft ? LEFT_ARM : RIGHT_ARM;
  const reach = (x - shoulder.x) * direction.x + (y - shoulder.y) * direction.y;
  return {
    isLeft,
    arm: ramp(20, 480, reach),
    wrist: ramp(440, 760, reach),
    head: headWeight(y) * (1 - ramp(20, 400, reach)),
    lift: liftWeight(y),
  };
}

export const armSkin = {
  weigh: weighArm,
  bend(params: JoyParams, weights: ReturnType<typeof weighArm>, point: Point) {
    const { shoulder, wrist } = weights.isLeft ? LEFT_ARM : RIGHT_ARM;
    const angle = weights.isLeft ? params.armL : params.armR;
    const wave = weights.isLeft ? -params.wrists : params.wrists;
    rotateAround(point, wave * weights.wrist, wrist.x, wrist.y);
    rotateAround(point, angle * weights.arm, shoulder.x, shoulder.y);
    rotateAround(point, params.head * weights.head, HEAD_PIVOT.x, HEAD_PIVOT.y);
    point.y -= BREATH_HEIGHT * params.breath * weights.lift;
  },
};
