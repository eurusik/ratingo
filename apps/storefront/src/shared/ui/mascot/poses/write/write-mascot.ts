import { createFace } from '@/shared/ui/mascot/engine/head-parts';
import { HeavyLidEye, type HeavyLidShape } from '@/shared/ui/mascot/engine/heavy-lid-eye';
import { MascotActor, type CreateActor } from '@/shared/ui/mascot/engine/mascot-actor';
import { createContours, type Pose } from '@/shared/ui/mascot/engine/pose';
import { findPart, findParts, setShown, writeAttribute } from '@/shared/ui/mascot/engine/svg-part';
import { jotDown, noticeYou, ponder } from './write-moves';
import { POSE_FLEX, REST, type WriteKey } from './write-params';
import { armSkin, bodySkin, BREATH_HEIGHT, HEAD_PIVOT } from './write-skin';

const TAIL_ROOT = '960 2200';

const TONGUE_ROOT = { x: 1800, y: 1152 };

const TONGUE_GONE = 0.06;

const EYE_LINES = { growth: 0.08, lineWidth: 21, shutWidth: 25 };

const EYES: readonly HeavyLidShape[] = [
  {
    ...EYE_LINES,
    open: [
      [1214, 952],
      [1285, 885],
      [1390, 850],
      [1478, 842],
    ],
    low: [
      [1214, 952],
      [1225, 1120],
      [1560, 1120],
      [1478, 842],
    ],
    shut: [
      [1222, 962],
      [1290, 1056],
      [1420, 1040],
      [1492, 905],
    ],
    pupil: { cx: 1430, cy: 900, rx: 50, ry: 57 },
    facing: { cx: 1358, cy: 968 },
  },
  {
    ...EYE_LINES,
    open: [
      [1704, 862],
      [1745, 745],
      [1860, 655],
      [1935, 730],
    ],
    low: [
      [1704, 862],
      [1745, 985],
      [2045, 965],
      [1935, 730],
    ],
    shut: [
      [1712, 868],
      [1760, 955],
      [1890, 935],
      [1952, 800],
    ],
    crease: [
      [1704, 862],
      [1664, 790],
      [1712, 722],
    ],
    creaseCorner: 0,
    pupil: { cx: 1886, cy: 757, rx: 48, ry: 60 },
    facing: { cx: 1832, cy: 836 },
  },
];

const flexibility = { rest: REST, flex: POSE_FLEX };

const write: Pose<WriteKey> = {
  rest: REST,
  flex: POSE_FLEX,
  sway(params, seconds, strength) {
    const { jot } = params;
    params.breath += (strength * (1 - Math.cos(seconds * 2))) / 2;
    params.penY += jot * 13 * Math.sin(seconds * 19);
    params.penX += jot * 9 * Math.sin(seconds * 9.5);
    params.tail += strength * 1.6 * Math.sin(seconds * 1.1);
    params.foot += strength * 5 * Math.sin(seconds * 2.4);
    params.lick += strength * 7 * Math.sin(seconds * 3.1);
  },
  assemble(art) {
    const pathsOf = (part: string) =>
      findParts(art, part).flatMap((group) => Array.from(group.querySelectorAll('path')));
    const face = findPart(art, 'face');
    const tongue = findPart(face, 'tongue');
    const eyes = findParts(face, 'eye').map((eye, index) => new HeavyLidEye(eye, EYES[index]));
    const tails = findParts(art, 'tail');
    return [
      ...createContours(pathsOf('body'), flexibility, bodySkin),
      ...createContours(pathsOf('arm'), flexibility, armSkin),
      createFace<WriteKey>(face, {
        pivot: HEAD_PIVOT,
        lift: ({ breath }) => -BREATH_HEIGHT * breath,
      }),
      {
        draw({ blink, look, lookY, meet, tail, tongue: out, lick }) {
          for (const eye of eyes) eye.draw({ blink, look, lookY, meet, frown: 0 });
          const turn = `rotate(${tail.toFixed(2)} ${TAIL_ROOT})`;
          for (const part of tails) writeAttribute(part, 'transform', turn);
          setShown(tongue, out > TONGUE_GONE);
          const { x, y } = TONGUE_ROOT;
          writeAttribute(
            tongue,
            'transform',
            `translate(${x} ${y}) rotate(${lick.toFixed(1)}) scale(${out.toFixed(3)}) translate(${-x} ${-y})`,
          );
        },
      },
    ];
  },
  openings: { greeting: jotDown },
  touch: { move: noticeYou },
  habits: { blinkEvery: [3, 5.5], gagEvery: [3, 5.5], gags: [jotDown, ponder] },
};

export const createWritingMascot: CreateActor = (stage, art, random) =>
  new MascotActor(stage, art, write, random);
