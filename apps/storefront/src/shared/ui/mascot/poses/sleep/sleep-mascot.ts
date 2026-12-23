import type { Point } from '@/shared/ui/mascot/engine/geometry';
import { createFace } from '@/shared/ui/mascot/engine/head-parts';
import { HeavyLidEye, type HeavyLidShape } from '@/shared/ui/mascot/engine/heavy-lid-eye';
import { MascotActor, type CreateActor } from '@/shared/ui/mascot/engine/mascot-actor';
import { ease } from '@/shared/ui/mascot/engine/move';
import { createContours, type Layer, type Pose } from '@/shared/ui/mascot/engine/pose';
import { findPart, findParts, setShown, writeAttribute } from '@/shared/ui/mascot/engine/svg-part';
import { chewInDream, flopDown, grumble, peek } from './sleep-moves';
import { GRAIN_INDEXES, POSE_FLEX, REST, type GrainIndex, type SleepKey } from './sleep-params';
import { bodySkin, HEAD_PIVOT, jawSkin } from './sleep-skin';

const EYE: HeavyLidShape = {
  open: [
    [1462, 1082],
    [1530, 1062],
    [1600, 1040],
    [1668, 1016],
  ],
  low: [
    [1462, 1082],
    [1476, 1200],
    [1660, 1172],
    [1668, 1016],
  ],
  shut: [
    [1473, 1107],
    [1533, 1165],
    [1627, 1104],
    [1652, 1042],
  ],
  pupil: { cx: 1562, cy: 1072, rx: 35, ry: 53 },
  growth: 0,
  lineWidth: 22,
  shutWidth: 27,
};

const SPILL_SOURCE: Point = { x: 700, y: 1880 };

function createGrain(grain: Element, index: GrainIndex): Layer<SleepKey> {
  const x = Number(grain.getAttribute('data-x'));
  const y = Number(grain.getAttribute('data-y'));
  const tilt = index % 2 ? 14 : -14;
  const flight = 4 * (210 + index * 45);
  return {
    draw(params) {
      const spill = params[`spill${index}`];
      const hop = params[`hop${index}`];
      const dx = (SPILL_SOURCE.x - x) * spill;
      const dy = (SPILL_SOURCE.y - y) * spill - flight * spill * (1 - spill) - 85 * hop;
      const turn = -300 * spill + tilt * hop;
      const size = 1 - 0.35 * spill;
      setShown(grain, spill <= 0.96);
      writeAttribute(
        grain,
        'transform',
        `translate(${dx.toFixed(1)} ${dy.toFixed(1)}) rotate(${turn.toFixed(1)} ${x} ${y}) translate(${x} ${y}) scale(${size.toFixed(3)}) translate(${-x} ${-y})`,
      );
    },
  };
}

const BREATH_SECONDS = 4.2;

const INHALE_SECONDS = 1.7;

const HEAD_DELAY_SECONDS = 0.35;

function breathAt(seconds: number): number {
  const phase = ((seconds % BREATH_SECONDS) + BREATH_SECONDS) % BREATH_SECONDS;
  if (phase < INHALE_SECONDS) return ease('inOut', phase / INHALE_SECONDS);
  return 1 - ease('inOut', (phase - INHALE_SECONDS) / (BREATH_SECONDS - INHALE_SECONDS));
}

const flexibility = { rest: REST, flex: POSE_FLEX };

const sleep: Pose<SleepKey> = {
  rest: REST,
  flex: POSE_FLEX,
  sway(params, seconds, strength) {
    params.breath += strength * breathAt(seconds);
    params.headBreath += strength * breathAt(seconds - HEAD_DELAY_SECONDS);
  },
  assemble(art) {
    const body = findPart(art, 'art');
    const jaw = findParts(body, 'jaw');
    const rest = Array.from(body.querySelectorAll('path')).filter((path) => !jaw.includes(path));
    const face = findPart(art, 'face');
    const eye = new HeavyLidEye(findPart(face, 'eye'), EYE);
    const grains = findParts(art, 'grain');
    return [
      ...createContours(rest, flexibility, bodySkin),
      ...createContours(jaw, flexibility, jawSkin),
      createFace<SleepKey>(face, {
        pivot: HEAD_PIVOT,
        lift: ({ headBreath }) => -9 * headBreath,
      }),
      { draw: ({ blink, look }) => eye.draw({ blink, look, lookY: 0, meet: 0, frown: 0 }) },
      ...GRAIN_INDEXES.map((index) => createGrain(grains[index], index)),
    ];
  },
  entrance: flopDown,
  touch: { move: peek, annoyed: { touches: 3, withinSeconds: 6, move: grumble } },
  habits: { gagEvery: [7, 11], gags: [chewInDream] },
};

export const createSleepingMascot: CreateActor = (stage, art, random) =>
  new MascotActor(stage, art, sleep, random);
