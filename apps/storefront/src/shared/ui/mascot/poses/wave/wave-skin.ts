import {
  heightAboveLine,
  ramp,
  rotateAround,
  type Point,
} from '@/shared/ui/mascot/engine/geometry';
import type { WaveParams } from './wave-params';

export const HEAD_PIVOT = { x: 1450, y: 1500 };

const HEAD_BREATH = 12;

const SHOULDER = { x: 2090, y: 1420 };

const WRIST = { x: 2450, y: 1100 };

const ARM_DIRECTION = { x: 0.68, y: -0.733 };

const liftWeight = (y: number) => 1 - ramp(1450, 2150, y);

function headWeight(x: number, y: number): number {
  const jaw = x < 1180 ? 1400 : 1440 - 160 * ramp(1300, 1880, x);
  return 1 - ramp(jaw, jaw + 330, y);
}

const BACK = { top: [1011, 1457], bottom: [838, 1871] } as const;

const TAIL_TOP = 1430;

function awayFromTail(x: number, y: number): number {
  if (y < TAIL_TOP) return 1;
  return ramp(-140, 60, heightAboveLine(x, y, BACK.top, BACK.bottom));
}

function weighBody(x: number, y: number) {
  const earL = heightAboveLine(x, y, [820, 940], [1120, 580]);
  const earR = heightAboveLine(x, y, [1460, 470], [1890, 640]);
  return {
    earL: x < 1130 && y < 960 ? ramp(0, 170, earL) : 0,
    earR: x > 1450 && x < 1960 && y < 660 ? ramp(0, 150, earR) : 0,
    head: headWeight(x, y) * awayFromTail(x, y),
    tail: y > 1470 ? ramp(840, 420, x) : 0,
    lift: liftWeight(y) * awayFromTail(x, y),
  };
}

export const headLift = ({ breath }: WaveParams) => -HEAD_BREATH * breath;

export const bodySkin = {
  weigh: weighBody,
  bend(params: WaveParams, weights: ReturnType<typeof weighBody>, point: Point) {
    rotateAround(point, params.earL * weights.earL, 960, 760);
    rotateAround(point, params.earR * weights.earR, 1690, 560);
    rotateAround(point, params.head * weights.head, HEAD_PIVOT.x, HEAD_PIVOT.y);
    rotateAround(point, params.tail * weights.tail, 830, 2200);
    point.y += headLift(params) * weights.lift;
  },
};

function weighArm(x: number, y: number) {
  const reach = (x - SHOULDER.x) * ARM_DIRECTION.x + (y - SHOULDER.y) * ARM_DIRECTION.y;
  return {
    arm: ramp(0, 480, reach),
    wrist: ramp(360, 640, reach),
    head: headWeight(x, y) * (1 - ramp(-60, 340, reach)),
    lift: liftWeight(y),
  };
}

export const armSkin = {
  weigh: weighArm,
  bend(params: WaveParams, weights: ReturnType<typeof weighArm>, point: Point) {
    rotateAround(point, params.wrist * weights.wrist, WRIST.x, WRIST.y);
    rotateAround(point, params.arm * weights.arm, SHOULDER.x, SHOULDER.y);
    rotateAround(point, params.head * weights.head, HEAD_PIVOT.x, HEAD_PIVOT.y);
    point.y += headLift(params) * weights.lift;
  },
};
