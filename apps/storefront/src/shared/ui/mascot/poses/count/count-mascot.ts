import { createFace } from '@/shared/ui/mascot/engine/head-parts';
import { HeavyLidEye, type HeavyLidShape } from '@/shared/ui/mascot/engine/heavy-lid-eye';
import { MascotActor, type CreateActor } from '@/shared/ui/mascot/engine/mascot-actor';
import { createContours, type Pose } from '@/shared/ui/mascot/engine/pose';
import { findPart, findParts, writeAttribute } from '@/shared/ui/mascot/engine/svg-part';
import { countFingers, doubtFingers, loseCount } from './count-moves';
import { POSE_FLEX, REST, type CountKey } from './count-params';
import { armSkin, bodySkin, BREATH_HEIGHT, HEAD_PIVOT, palmSkin } from './count-skin';

const TAIL_ROOT = '1040 2330';

const EYE_LINES = { growth: 0.1, lineWidth: 21, shutWidth: 25 };

const EYES: readonly HeavyLidShape[] = [
  {
    ...EYE_LINES,
    open: [
      [1262, 816],
      [1350, 784],
      [1450, 752],
      [1540, 732],
    ],
    low: [
      [1262, 816],
      [1295, 945],
      [1565, 950],
      [1540, 732],
    ],
    shut: [
      [1268, 826],
      [1330, 900],
      [1475, 872],
      [1540, 760],
    ],
    crease: [
      [1540, 732],
      [1537, 712],
      [1514, 697],
    ],
    creaseCorner: 3,
    pupil: { cx: 1500, cy: 843, rx: 41, ry: 50 },
    facing: { cx: 1410, cy: 832 },
  },
  {
    ...EYE_LINES,
    open: [
      [1712, 672],
      [1790, 622],
      [1870, 594],
      [1940, 588],
    ],
    low: [
      [1712, 672],
      [1725, 835],
      [1975, 860],
      [1940, 588],
    ],
    shut: [
      [1718, 684],
      [1765, 768],
      [1890, 740],
      [1940, 622],
    ],
    crease: [
      [1712, 672],
      [1702, 610],
      [1752, 554],
    ],
    creaseCorner: 0,
    pupil: { cx: 1854, cy: 745, rx: 39, ry: 51 },
    facing: { cx: 1838, cy: 694 },
  },
];

const flexibility = { rest: REST, flex: POSE_FLEX };

const count: Pose<CountKey> = {
  rest: REST,
  flex: POSE_FLEX,
  sway(params, seconds, strength) {
    params.breath += (strength * (1 - Math.cos(seconds * 2))) / 2;
    params.reachY += strength * 5 * Math.sin(seconds * 2.6);
    params.tail += strength * 2.4 * Math.sin(seconds * 1.2);
  },
  assemble(art) {
    const pathsOf = (part: string) =>
      findParts(art, part).flatMap((group) => Array.from(group.querySelectorAll('path')));
    const face = findPart(art, 'face');
    const eyes = findParts(face, 'eye').map((eye, index) => new HeavyLidEye(eye, EYES[index]));
    const tails = findParts(art, 'tail');
    return [
      ...createContours(pathsOf('body'), flexibility, bodySkin),
      ...createContours(pathsOf('palm'), flexibility, palmSkin),
      ...createContours(pathsOf('arm'), flexibility, armSkin),
      createFace<CountKey>(face, {
        pivot: HEAD_PIVOT,
        lift: ({ breath }) => -BREATH_HEIGHT * breath,
      }),
      {
        draw({ blink, look, lookY, meet, tail }) {
          for (const eye of eyes) eye.draw({ blink, look, lookY, meet, frown: 0 });
          const turn = `rotate(${tail.toFixed(2)} ${TAIL_ROOT})`;
          for (const part of tails) writeAttribute(part, 'transform', turn);
        },
      },
    ];
  },
  openings: { greeting: countFingers },
  touch: { move: loseCount },
  habits: { blinkEvery: [3, 5.5], gagEvery: [8, 11], gags: [doubtFingers, countFingers] },
};

export const createCountingMascot: CreateActor = (stage, art, random) =>
  new MascotActor(stage, art, count, random);
