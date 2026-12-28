import {
  heightAboveLine,
  ramp,
  rotateAround,
  type Point,
  type Vertex,
} from '@/shared/ui/mascot/engine/geometry';
import type { CountParams } from './count-params';

export const HEAD_PIVOT = { x: 1560, y: 1180 };

export const BREATH_HEIGHT = 11;

const PALM_ELBOW = { x: 2330, y: 1660 };

const PALM_WRIST = { x: 2190, y: 1530 };

const FINGER_FOLD = 0.24;

const FINGERS = {
  first: { root: [2075, 1300], tip: [1975, 1190] },
  second: { root: [2155, 1270], tip: [2137, 1085] },
  third: { root: [2225, 1290], tip: [2290, 1130] },
} as const;

type Finger = keyof typeof FINGERS;

const FINGER_NAMES = ['first', 'second', 'third'] as const;

const liftWeight = (y: number) => 1 - ramp(1500, 2350, y);

function weighBody(x: number, y: number) {
  const earL = heightAboveLine(x, y, [935, 640], [1290, 370]);
  const earR = heightAboveLine(x, y, [1610, 300], [1960, 420]);
  return {
    earL: x < 1310 && y < 660 ? ramp(0, 160, earL) : 0,
    earR: x > 1590 && y < 420 ? ramp(0, 150, earR) : 0,
    head: 1 - ramp(1010, 1250, y),
    lift: liftWeight(y),
  };
}

export const bodySkin = {
  weigh: weighBody,
  bend(params: CountParams, weights: ReturnType<typeof weighBody>, point: Point) {
    rotateAround(point, params.earL * weights.earL, 1115, 510);
    rotateAround(point, params.earR * weights.earR, 1785, 355);
    rotateAround(point, params.head * weights.head, HEAD_PIVOT.x, HEAD_PIVOT.y);
    point.y -= BREATH_HEIGHT * params.breath * weights.lift;
  },
};

function weighArm(x: number, y: number) {
  const reach = ramp(1080, 1420 + 200 * ramp(1560, 1800, y), x);
  return { reach, lift: liftWeight(y) };
}

export const armSkin = {
  weigh: weighArm,
  bend(params: CountParams, weights: ReturnType<typeof weighArm>, point: Point) {
    point.x += params.reachX * weights.reach;
    point.y += params.reachY * weights.reach - BREATH_HEIGHT * params.breath * weights.lift;
  },
};

function foldOf(finger: Finger, x: number, y: number, belongs: number): Vertex {
  const { root, tip } = FINGERS[finger];
  const alongX = tip[0] - root[0];
  const alongY = tip[1] - root[1];
  const share = ((x - root[0]) * alongX + (y - root[1]) * alongY) / (alongX ** 2 + alongY ** 2);
  const fold = ramp(0, 0.9, share) * FINGER_FOLD * belongs;
  return [-alongX * fold, -alongY * fold];
}

function weighPalm(x: number, y: number) {
  const third = ramp(2190, 2234, x);
  const pastFirst = ramp(-16, 16, x - 2035 - (y - 1120) * 0.45);
  return {
    first: foldOf('first', x, y, 1 - pastFirst),
    second: foldOf('second', x, y, pastFirst * (1 - third)),
    third: foldOf('third', x, y, third),
    forearm: 1 - ramp(1480, 1720, y),
    wrist: 1 - ramp(1400, 1620, y),
    lift: liftWeight(y),
  };
}

export const palmSkin = {
  weigh: weighPalm,
  bend(params: CountParams, weights: ReturnType<typeof weighPalm>, point: Point) {
    for (const finger of FINGER_NAMES) {
      point.x += weights[finger][0] * params[finger];
      point.y += weights[finger][1] * params[finger];
    }
    rotateAround(point, params.wrist * weights.wrist, PALM_WRIST.x, PALM_WRIST.y);
    rotateAround(point, params.palm * weights.forearm, PALM_ELBOW.x, PALM_ELBOW.y);
    point.y -= BREATH_HEIGHT * params.breath * weights.lift;
  },
};
