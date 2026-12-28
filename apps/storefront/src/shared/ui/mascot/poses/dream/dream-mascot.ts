import { HeavyLidEye, type HeavyLidShape } from '@/shared/ui/mascot/engine/heavy-lid-eye';
import { MascotActor, type CreateActor } from '@/shared/ui/mascot/engine/mascot-actor';
import { createContours, type Pose } from '@/shared/ui/mascot/engine/pose';
import { findPart, findParts, writeAttribute } from '@/shared/ui/mascot/engine/svg-part';
import { admireTicket, daydream, hideTicket } from './dream-moves';
import { POSE_FLEX, REST, type DreamKey } from './dream-params';
import { bodySkin, BREATH_HEIGHT, HEAD_PIVOT, hugSkin } from './dream-skin';

const TAIL_ROOT = '1130 2060';

const TAIL_LEAN = 0.4;

const EYE_LINES = { growth: 0.12, lineWidth: 21, shutWidth: 25 };

const EYES: readonly HeavyLidShape[] = [
  {
    ...EYE_LINES,
    open: [
      [1330, 748],
      [1420, 712],
      [1515, 682],
      [1606, 664],
    ],
    low: [
      [1330, 748],
      [1345, 875],
      [1665, 880],
      [1606, 664],
    ],
    shut: [
      [1338, 760],
      [1390, 846],
      [1545, 818],
      [1604, 690],
    ],
    crease: [
      [1606, 664],
      [1604, 626],
      [1562, 608],
    ],
    creaseCorner: 3,
    pupil: { cx: 1549, cy: 700, rx: 41, ry: 46 },
    facing: { cx: 1475, cy: 742 },
  },
  {
    ...EYE_LINES,
    open: [
      [1772, 616],
      [1838, 585],
      [1905, 556],
      [1972, 538],
    ],
    low: [
      [1772, 616],
      [1785, 735],
      [2035, 735],
      [1972, 538],
    ],
    shut: [
      [1780, 626],
      [1822, 706],
      [1935, 682],
      [1974, 562],
    ],
    crease: [
      [1772, 616],
      [1742, 560],
      [1796, 512],
    ],
    creaseCorner: 0,
    pupil: { cx: 1930, cy: 580, rx: 33, ry: 42 },
    facing: { cx: 1880, cy: 626 },
  },
];

const flexibility = { rest: REST, flex: POSE_FLEX };

const dream: Pose<DreamKey> = {
  rest: REST,
  flex: POSE_FLEX,
  sway(params, seconds, strength) {
    const wave = strength * Math.sin(seconds * 1.25);
    params.breath += (strength * (1 - Math.cos(seconds * 1.8))) / 2;
    params.lean += 20 * wave;
    params.head += 1.8 * wave;
    params.tail += strength * 3.4 * Math.sin(seconds * 1.25 - 0.9);
  },
  assemble(art) {
    const pathsOf = (part: string) =>
      findParts(art, part).flatMap((group) => Array.from(group.querySelectorAll('path')));
    const face = findPart(art, 'face');
    const eyes = findParts(face, 'eye').map((eye, index) => new HeavyLidEye(eye, EYES[index]));
    const tails = findParts(art, 'tail');
    return [
      ...createContours(pathsOf('body'), flexibility, bodySkin),
      ...createContours(pathsOf('hug'), flexibility, hugSkin),
      {
        draw({ blink, look, lookY, meet, tail, head, lean, breath }) {
          for (const eye of eyes) eye.draw({ blink, look, lookY, meet, frown: 0 });
          const shift = `translate(${lean.toFixed(1)} ${(-BREATH_HEIGHT * breath).toFixed(1)})`;
          const turn = `rotate(${head.toFixed(2)} ${HEAD_PIVOT.x} ${HEAD_PIVOT.y})`;
          writeAttribute(face, 'transform', `${shift} ${turn}`);
          const wag = `translate(${(lean * TAIL_LEAN).toFixed(1)} 0) rotate(${tail.toFixed(2)} ${TAIL_ROOT})`;
          for (const part of tails) writeAttribute(part, 'transform', wag);
        },
      },
    ];
  },
  openings: { greeting: daydream },
  touch: { move: hideTicket },
  habits: { blinkEvery: [3, 5.5], gagEvery: [3.5, 6], gags: [daydream, admireTicket] },
};

export const createDreamingMascot: CreateActor = (stage, art, random) =>
  new MascotActor(stage, art, dream, random);
