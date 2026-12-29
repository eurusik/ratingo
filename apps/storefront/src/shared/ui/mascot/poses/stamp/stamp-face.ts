import type { Glance } from '@/shared/ui/mascot/engine/eye-parts';
import { lerp, mixVertex, ramp, type Vertex } from '@/shared/ui/mascot/engine/geometry';
import { HeavyLidEye, type HeavyLidShape } from '@/shared/ui/mascot/engine/heavy-lid-eye';
import type { Params } from '@/shared/ui/mascot/engine/move';
import {
  findPart,
  findParts,
  writeAttribute,
  writeNumber,
} from '@/shared/ui/mascot/engine/svg-part';
import { smoothRun } from '../plane/drawn-line';
import type { StampKey } from './stamp-params';

const EYE_LINES = { growth: 0.04, lineWidth: 21, shutWidth: 25 };

const EYES: readonly HeavyLidShape[] = [
  {
    ...EYE_LINES,
    open: [
      [1282, 646],
      [1375, 626],
      [1468, 606],
      [1560, 592],
    ],
    low: [
      [1282, 646],
      [1330, 778],
      [1575, 775],
      [1560, 592],
    ],
    shut: [
      [1290, 668],
      [1352, 742],
      [1490, 732],
      [1562, 636],
    ],
    crease: [
      [1560, 592],
      [1562, 562],
      [1524, 541],
    ],
    creaseCorner: 3,
    pupil: { cx: 1387, cy: 652, rx: 40, ry: 45 },
    facing: { cx: 1424, cy: 648 },
  },
  {
    ...EYE_LINES,
    open: [
      [1706, 580],
      [1775, 558],
      [1845, 536],
      [1908, 518],
    ],
    low: [
      [1706, 580],
      [1735, 700],
      [1935, 705],
      [1908, 518],
    ],
    shut: [
      [1714, 600],
      [1757, 670],
      [1875, 660],
      [1910, 558],
    ],
    crease: [
      [1706, 580],
      [1690, 526],
      [1744, 488],
    ],
    creaseCorner: 0,
    pupil: { cx: 1783, cy: 580, rx: 35, ry: 46 },
    facing: { cx: 1792, cy: 598 },
  },
];

const FAR_EYE_REACH = 0.68;

const LIPS_CALM: readonly Vertex[] = [
  [1480, 797],
  [1493, 818],
  [1517, 835],
  [1549, 843],
  [1584, 843],
  [1622, 834],
  [1662, 817],
  [1704, 800],
  [1728, 812],
  [1750, 823],
  [1773, 831],
];

const LIPS_SMILING: readonly Vertex[] = [
  [1476, 803],
  [1500, 825],
  [1532, 840],
  [1572, 847],
  [1612, 843],
  [1650, 831],
  [1684, 815],
  [1711, 797],
  [1760, 801],
  [1806, 786],
  [1840, 749],
];

const BLOWING = { x: 1692, y: 856, rx: 41, ry: 58, lean: 8 };

const lipsAround = (way: 1 | -1): Vertex[] =>
  LIPS_CALM.map((_, index) => {
    const angle = Math.PI * (1 - index / (LIPS_CALM.length - 1));
    const [x, y] = [BLOWING.rx * Math.cos(angle), way * BLOWING.ry * Math.sin(angle)];
    const lean = (BLOWING.lean * Math.PI) / 180;
    return [
      BLOWING.x + x * Math.cos(lean) - y * Math.sin(lean),
      BLOWING.y + x * Math.sin(lean) + y * Math.cos(lean),
    ];
  });

const UPPER_BLOWING = lipsAround(-1);
const LOWER_BLOWING = lipsAround(1);

const PURSED = LIPS_CALM.map((_, index): Vertex => {
  const across = (index / (LIPS_CALM.length - 1)) * 2 - 1;
  return [BLOWING.x + across * BLOWING.rx * 0.7, BLOWING.y - BLOWING.ry * 0.3];
});

const mixLips = (from: readonly Vertex[], to: readonly Vertex[], t: number) =>
  from.map((point, index) => mixVertex(point, to[index], t));

export function createEyes(face: Element) {
  const eyes = findParts(face, 'eye').map((eye, index) => new HeavyLidEye(eye, EYES[index]));
  const shine = findPart(face, 'shine');

  return ({ look, lookY, meet }: Glance, blink: number): void => {
    eyes.forEach((eye, index) =>
      eye.draw({ look: index ? look * FAR_EYE_REACH : look, lookY, meet, blink, frown: 0 }),
    );
    const size = ramp(0.55, 1, meet) * (1 - ramp(0.25, 0.5, blink));
    writeNumber(shine, 'r', 9.5 * size);
  };
}

export function createLips(face: Element) {
  const mouth = findPart(face, 'mouth');
  const tongue = findPart(face, 'tongue');

  return ({ smile, blow }: Params<StampKey>): void => {
    const calm = mixLips(LIPS_CALM, LIPS_SMILING, smile);
    const pursed = mixLips(calm, PURSED, ramp(0, 0.5, blow));
    const parted = ramp(0.4, 1, blow);
    const upper = mixLips(pursed, UPPER_BLOWING, parted);
    const lower = mixLips(pursed, LOWER_BLOWING, parted);
    writeAttribute(mouth, 'd', `M${smoothRun(upper)}L${smoothRun([...lower].reverse())}Z`);
    const open = ramp(0.65, 1, blow);
    writeNumber(tongue, 'rx', 24 * open);
    writeNumber(tongue, 'ry', lerp(0, 34, open));
  };
}
