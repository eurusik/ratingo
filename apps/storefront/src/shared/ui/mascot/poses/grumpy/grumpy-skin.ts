import {
  heightAboveLine,
  isInside,
  lerp,
  ramp,
  rotateAround,
  spotWeight,
  type Point,
} from '@/shared/ui/mascot/engine/geometry';
import type { GrumpyParams } from './grumpy-params';
import { TAIL_OUTLINE } from './grumpy-tail-outline';

export const HEAD_PIVOT = { x: 1480, y: 1480 };

export const PAW_PIVOT = { x: 900, y: 1800 };

export const BREATH_HEIGHT = 11;

function faceShare(x: number, y: number): number {
  if (y <= 1125) return 1 - ramp(2119, 2134, x);
  if (x < 1880) return 1;
  return ramp(-12, 12, heightAboveLine(x, y, [1880, 1290], [2135, 1125]));
}

function headWeight(x: number, y: number, face: number): number {
  const besideArm = x < 1820 ? 1 : 1 - ramp(1970, 2090, x);
  const besideFace = lerp(besideArm, 1, face);
  const aboveChest = 1 - ramp(1330, 1600, y);
  if (y <= 1125) return besideFace * aboveChest * face;
  if (x <= 1820) return besideFace * aboveChest;
  return besideFace * lerp(1 - ramp(1300, 1560, y), aboveChest, face);
}

const TAIL_WEIGHTS = {
  earL: 0,
  earR: 0,
  head: 0,
  browL: 0,
  browR: 0,
  film: 0,
  furL: 0,
  furR: 0,
  lift: 0,
  arm: 0,
};

function weigh(x: number, y: number): typeof TAIL_WEIGHTS {
  if (isInside(x, y, TAIL_OUTLINE)) return TAIL_WEIGHTS;
  const face = faceShare(x, y);
  const earL = heightAboveLine(x, y, [720, 800], [1030, 590]);
  const earR = heightAboveLine(x, y, [1500, 545], [1830, 660]);
  const insideCheek = ramp(30, 110, -heightAboveLine(x, y, [1760, 640], [2010, 900]));
  return {
    earL: x < 1060 ? ramp(0, 150, earL) : 0,
    earR: x > 1440 && y < 680 ? ramp(0, 130, earR) : 0,
    head: headWeight(x, y, face),
    browL: spotWeight(x, y, { cx: 1270, cy: 820, rx: 170, ry: 85, softness: 1.3 }),
    browR: spotWeight(x, y, { cx: 1680, cy: 750, rx: 120, ry: 70, softness: 0.9 }) * insideCheek,
    film:
      ramp(800, 1040, x) *
      (1 - ramp(1480, 1760, x)) *
      ramp(1330, 1480, y) *
      (1 - ramp(1780, 1880, y)),
    furL: ramp(930, 700, x) * ramp(790, 900, y) * (1 - ramp(1362, 1402, y)),
    furR: ramp(1990, 2095, x) * ramp(850, 930, y) * face,
    lift: 1 - ramp(1480, 2060, y),
    arm: ramp(1960, 2130, x) * (1 - ramp(1700, 1800, y)) * (1 - face),
  };
}

export const skin = {
  weigh,
  bend(params: GrumpyParams, weights: typeof TAIL_WEIGHTS, point: Point) {
    const { frown, fur } = params;
    rotateAround(point, 4 * frown * weights.browL, 1130, 860);
    point.y += 14 * frown * weights.browL;
    rotateAround(point, -4 * frown * weights.browR, 1850, 760);
    point.y += 14 * frown * weights.browR;
    rotateAround(point, fur * weights.furL, 930, 1080);
    rotateAround(point, 0.7 * fur * weights.furR, 1990, 1010);
    rotateAround(point, params.earL * weights.earL, 860, 690);
    rotateAround(point, params.earR * weights.earR, 1670, 600);
    rotateAround(point, params.head * weights.head, HEAD_PIVOT.x, HEAD_PIVOT.y);
    rotateAround(point, params.arm * weights.arm, 1930, 1580);
    rotateAround(point, params.paw * weights.film, PAW_PIVOT.x, PAW_PIVOT.y);
    point.y -= BREATH_HEIGHT * params.breath * weights.lift;
  },
};
