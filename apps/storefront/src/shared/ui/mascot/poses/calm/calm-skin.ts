import {
  clamp,
  heightAboveLine,
  lerp,
  ramp,
  rotateAround,
  spotWeight,
  type Point,
} from '@/shared/ui/mascot/engine/geometry';
import type { CalmParams } from './calm-params';

export const HEAD_PIVOT = { x: 1850, y: 1020 };

export const BUCKET_PIVOT = { x: 1800, y: 1500 };

export const HEAD_BREATH = 13;

export const BUCKET_BREATH = 5.3;

export const PULL_DISTANCE = 64;

export const bucketTilt = ({ pull, dig }: CalmParams) => -6 * pull + 1.6 * dig;

export const bucketDrop = ({ pull, dig }: CalmParams) => 6 * pull + 9 * dig;

function holdingArmWeight(x: number, y: number, shoulderY: readonly [number, number]): number {
  const across = ramp(1230, 1690, x) * (1 - ramp(1800, 2000, x));
  return across * ramp(...shoulderY, y) * (1 - ramp(1410, 1500, y));
}

export function weighBody(x: number, y: number) {
  const earL = heightAboveLine(x, y, [1390, 500], [1700, 255]);
  const earR = heightAboveLine(x, y, [2000, 232], [2275, 362]);
  const besideNeck = 1 - ramp(845, 930, y) * ramp(2400, 2450, x);
  return {
    earL: x < 1720 && y < 560 ? ramp(0, 170, earL) : 0,
    earR: x > 1960 && y < 420 ? ramp(0, 150, earR) : 0,
    chin: spotWeight(x, y, { cx: 2040, cy: 965, rx: 230, ry: 30, softness: 1.4 }),
    head: (1 - ramp(900, 1090, y)) * ramp(1130, 1230, x) * besideNeck,
    tail: ramp(1230, 720, x) * ramp(900, 1060, y),
    lift: 1 - ramp(1050, 1850, y),
    armpit: 0,
    chestDip: 0,
    holdingArm: holdingArmWeight(x, y, [1005, 1100]),
    belly: spotWeight(x, y, { cx: 1950, cy: 1450, rx: 420, ry: 260, softness: 1 }),
  };
}

type BodyWeights = ReturnType<typeof weighBody>;

export function weighChest(x: number, y: number): BodyWeights {
  return {
    ...weighBody(x, y),
    armpit: spotWeight(x, y, { cx: 2345, cy: 1085, rx: 62, ry: 62, softness: 0.7 }),
    chestDip: spotWeight(x, y, { cx: 2290, cy: 1030, rx: 120, ry: 90, softness: 0.8 }),
    holdingArm: holdingArmWeight(x, y, [930, 1150]),
  };
}

export function weighLimb(x: number, y: number): BodyWeights {
  return { ...weighBody(x, y), head: 0, chin: 0 };
}

function followBucket(params: CalmParams, weight: number, point: Point): void {
  if (!weight) return;
  const { x, y } = point;
  rotateAround(point, bucketTilt(params), BUCKET_PIVOT.x, BUCKET_PIVOT.y);
  point.x = lerp(x, point.x - PULL_DISTANCE * params.pull, weight);
  point.y = lerp(y, point.y + bucketDrop(params), weight);
}

export function bendBody(params: CalmParams, weights: BodyWeights, point: Point): void {
  const { arm, mouth, breath } = params;
  point.y += 20 * mouth * weights.chin;
  point.x += 55 * weights.armpit * clamp(-arm / 10) * (1 - ramp(13, 22, -arm));
  point.y += 85 * weights.chestDip * ramp(13, 24, -arm);
  followBucket(params, weights.holdingArm, point);
  rotateAround(point, params.earL * weights.earL, 1530, 400);
  rotateAround(point, params.earR * weights.earR, 2150, 300);
  rotateAround(point, params.head * weights.head, HEAD_PIVOT.x, HEAD_PIVOT.y);
  rotateAround(point, params.tail * weights.tail, 1250, 1700);
  point.y -= breath * lerp(HEAD_BREATH * weights.lift, BUCKET_BREATH, weights.holdingArm);
  point.x += (point.x - 1950) * 0.022 * breath * weights.belly * (1 - weights.holdingArm);
}

export const popcornSkin = {
  weigh(x: number, y: number) {
    const heap = ramp(12, 95, heightAboveLine(x, y, [1737, 1120], [2305, 1200]));
    const nearPaw = spotWeight(x, y, { cx: 2150, cy: 1090, rx: 110, ry: 170, softness: 2.2 });
    return { heap, nearPaw: heap * nearPaw, wave: heap * Math.sin(x / 62) };
  },
  bend(
    { stir, rock }: CalmParams,
    { heap, nearPaw, wave }: { heap: number; nearPaw: number; wave: number },
    point: Point,
  ) {
    point.y -= 32 * stir * nearPaw + 13 * rock * wave;
    point.x += -14 * stir * nearPaw + 12 * rock * heap;
  },
};
