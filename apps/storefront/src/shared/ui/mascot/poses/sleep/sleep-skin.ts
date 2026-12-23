import {
  heightAboveLine,
  ramp,
  rotateAround,
  spotWeight,
  type Point,
} from '@/shared/ui/mascot/engine/geometry';
import type { SleepParams } from './sleep-params';

export const HEAD_PIVOT = { x: 1500, y: 1550 };

function weigh(x: number, y: number) {
  const earL = heightAboveLine(x, y, [735, 1270], [975, 955]);
  const earR = heightAboveLine(x, y, [1285, 815], [1620, 870]);
  return {
    earL: x < 990 && y < 1290 ? ramp(0, 170, earL) : 0,
    earR: x > 1240 && y < 900 ? ramp(0, 160, earR) : 0,
    body: ramp(1700, 2150, x) * ramp(2080, 1500, y),
    back: spotWeight(x, y, { cx: 2300, cy: 1500, rx: 330, ry: 330, softness: 0.8 }),
    head: (1 - ramp(1330, 1580, y)) * (1 - ramp(1700, 2000, x)),
    jaw: ramp(1345, 1375, y),
  };
}

type Weights = ReturnType<typeof weigh>;

function bendBody(params: SleepParams, weights: Weights, point: Point): void {
  point.y -= 34 * params.breath * weights.body;
  point.x += 12 * params.breath * weights.back;
  rotateAround(point, params.head * weights.head, HEAD_PIVOT.x, HEAD_PIVOT.y);
  point.y -= 9 * params.headBreath * weights.head;
}

export const bodySkin = {
  weigh,
  bend(params: SleepParams, weights: Weights, point: Point) {
    rotateAround(point, params.earL * weights.earL, 860, 1110);
    rotateAround(point, params.earR * weights.earR, 1450, 850);
    bendBody(params, weights, point);
  },
};

export const jawSkin = {
  weigh,
  bend(params: SleepParams, weights: Weights, point: Point) {
    point.y += (point.y - 1352) * 0.42 * params.mouth * weights.jaw;
    bendBody(params, weights, point);
  },
};
