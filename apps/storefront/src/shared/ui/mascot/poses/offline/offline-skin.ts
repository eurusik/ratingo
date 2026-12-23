import {
  heightAboveLine,
  ramp,
  rotateAround,
  type Point,
} from '@/shared/ui/mascot/engine/geometry';
import type { OfflineParams } from './offline-params';

export const HEAD_PIVOT = { x: 1500, y: 1500 };

const HEAD_BREATH = 12;

const ELBOW = { x: 2240, y: 1810 };

const ALONG_HEAD = { x: 0.64, y: -0.77 };

const PLUG_LEFT_EDGE = 2265;

const PLUG_TOP = 1000;

const liftWeight = (y: number) => 1 - ramp(1450, 2150, y);

function neckWeight(x: number, y: number): number {
  const jaw = 1370 - 90 * ramp(1300, 1900, x);
  return 1 - ramp(jaw, jaw + 330, y);
}

function headWeight(x: number, y: number): number {
  const isAboveShoulder = heightAboveLine(x, y, [1945, 1287], [2270, 1180]) > 0;
  const isHead = y < PLUG_TOP || (x < PLUG_LEFT_EDGE && isAboveShoulder);
  return neckWeight(x, y) * (isHead ? 1 : 1 - ramp(1940, 2120, x));
}

const BACK = { top: [1028, 1525], bottom: [876, 1966] } as const;

const TAIL_TOP = 1480;

function awayFromTail(x: number, y: number): number {
  if (y < TAIL_TOP) return 1;
  return ramp(-140, 60, heightAboveLine(x, y, BACK.top, BACK.bottom));
}

function weighBody(x: number, y: number) {
  const earL = heightAboveLine(x, y, [1040, 800], [1300, 580]);
  const earR = heightAboveLine(x, y, [1655, 505], [1990, 644]);
  return {
    earL: x < 1310 && y < 850 ? ramp(0, 170, earL) : 0,
    earR: x > 1640 && x < 2060 && y < 660 ? ramp(0, 150, earR) : 0,
    head: headWeight(x, y) * awayFromTail(x, y),
    plug: ramp(2040, 2200, x) * (1 - ramp(1520, 1840, y)) * (1 - headWeight(x, y)),
    tail: y > 1500 ? ramp(850, 420, x) : 0,
    lift: liftWeight(y) * awayFromTail(x, y),
  };
}

export const headLift = ({ breath }: OfflineParams) => -HEAD_BREATH * breath;

export const bodySkin = {
  weigh: weighBody,
  bend(params: OfflineParams, weights: ReturnType<typeof weighBody>, point: Point) {
    rotateAround(point, params.earL * weights.earL, 1160, 700);
    rotateAround(point, params.earR * weights.earR, 1830, 570);
    rotateAround(point, params.head * weights.head, HEAD_PIVOT.x, HEAD_PIVOT.y);
    rotateAround(point, params.plug * weights.plug, ELBOW.x, ELBOW.y);
    rotateAround(point, params.tail * weights.tail, 850, 2200);
    point.y += headLift(params) * weights.lift;
  },
};

function weighArm(x: number, y: number) {
  return {
    scratch: 1 - ramp(860, 1330, y),
    head: neckWeight(x, y),
    lift: liftWeight(y),
  };
}

export const armSkin = {
  weigh: weighArm,
  bend(params: OfflineParams, weights: ReturnType<typeof weighArm>, point: Point) {
    point.x += ALONG_HEAD.x * params.scratch * weights.scratch;
    point.y += ALONG_HEAD.y * params.scratch * weights.scratch;
    rotateAround(point, params.head * weights.head, HEAD_PIVOT.x, HEAD_PIVOT.y);
    point.y += headLift(params) * weights.lift;
  },
};
