import { createFace } from '@/shared/ui/mascot/engine/head-parts';
import { HeavyLidEye, type HeavyLidShape } from '@/shared/ui/mascot/engine/heavy-lid-eye';
import { MascotActor, type CreateActor } from '@/shared/ui/mascot/engine/mascot-actor';
import { createContours, type Pose } from '@/shared/ui/mascot/engine/pose';
import { findPart, findParts, writeAttribute } from '@/shared/ui/mascot/engine/svg-part';
import { createLeg } from './hurry-legs';
import { catchReels, checkOnYou, tossReels } from './hurry-moves';
import { POSE_FLEX, REST, type HurryKey } from './hurry-params';
import { bodySkin, CARRY_HEIGHT, HEAD_PIVOT } from './hurry-skin';
import { hipRise } from './hurry-step';

const TWO_STEPS_SECONDS = 1.2;

const TAIL_ROOT = '1310 1930';

const EYE_LINES = { growth: 0.12, lineWidth: 21, shutWidth: 25 };

const EYES: readonly HeavyLidShape[] = [
  {
    ...EYE_LINES,
    open: [
      [1315, 868],
      [1407, 845],
      [1498, 823],
      [1590, 800],
    ],
    low: [
      [1315, 868],
      [1362, 1032],
      [1612, 976],
      [1590, 800],
    ],
    shut: [
      [1323, 880],
      [1386, 958],
      [1546, 916],
      [1586, 814],
    ],
    crease: [
      [1590, 798],
      [1582, 772],
      [1550, 758],
    ],
    creaseCorner: 3,
    pupil: { cx: 1538, cy: 872, rx: 42, ry: 58 },
    facing: { cx: 1462, cy: 886 },
  },
  {
    ...EYE_LINES,
    open: [
      [1740, 745],
      [1805, 719],
      [1870, 694],
      [1935, 668],
    ],
    low: [
      [1740, 745],
      [1778, 912],
      [1966, 846],
      [1935, 668],
    ],
    shut: [
      [1748, 757],
      [1796, 838],
      [1910, 796],
      [1932, 682],
    ],
    crease: [
      [1740, 743],
      [1726, 692],
      [1766, 652],
    ],
    creaseCorner: 0,
    pupil: { cx: 1874, cy: 772, rx: 35, ry: 52 },
    facing: { cx: 1846, cy: 782 },
  },
];

const flexibility = { rest: REST, flex: POSE_FLEX };

const hurry: Pose<HurryKey> = {
  rest: REST,
  flex: POSE_FLEX,
  sway(params, seconds, strength) {
    const phase = seconds / TWO_STEPS_SECONDS;
    const turn = phase * Math.PI * 2;
    params.walk = phase;
    params.bob = hipRise(phase);
    params.carry += strength * 0.45 * Math.sin(turn * 2 - 2.4);
    params.stack += strength * 0.4 * Math.sin(turn);
    params.tail += strength * 4 * Math.sin(turn - 0.8);
    params.head += strength * 1.3 * Math.sin(turn + 0.4);
  },
  assemble(art) {
    const face = findPart(art, 'face');
    const eyes = findParts(face, 'eye').map((eye, index) => new HeavyLidEye(eye, EYES[index]));
    const run = findPart(art, 'run');
    const body = findParts(art, 'body').flatMap((group) =>
      Array.from(group.querySelectorAll('path')),
    );
    const placeAll = (part: string) => {
      const groups = findParts(art, part);
      return (transform: string) => {
        for (const group of groups) writeAttribute(group, 'transform', transform);
      };
    };
    const [placeTail, placeHands, placeBottom, placeMiddle, placeTop] = [
      'tail',
      'hands',
      'bottom',
      'middle',
      'top',
    ].map(placeAll);
    return [
      ...createContours(body, flexibility, bodySkin),
      createLeg(art, 'far'),
      createLeg(art, 'near'),
      createFace<HurryKey>(face, { pivot: HEAD_PIVOT, lift: () => 0 }),
      {
        draw({ blink, look, lookY, meet }) {
          for (const eye of eyes) eye.draw({ blink, look, lookY, meet, frown: 0 });
        },
      },
      {
        draw({ bob, tail, carry, stack, toss }) {
          const lift = -CARRY_HEIGHT * carry;
          writeAttribute(run, 'transform', `translate(0 ${(-bob).toFixed(1)})`);
          placeTail(`rotate(${tail.toFixed(2)} ${TAIL_ROOT})`);
          placeHands(`translate(0 ${lift.toFixed(1)})`);
          placeBottom(`translate(0 ${lift.toFixed(1)})`);
          placeMiddle(
            `translate(${(16 * stack).toFixed(1)} ${(lift - 45 * toss).toFixed(1)}) rotate(${(1.1 * stack).toFixed(2)} 2182 1470)`,
          );
          placeTop(
            `translate(${(44 * stack).toFixed(1)} ${(lift - 120 * toss).toFixed(1)}) rotate(${(2.6 * stack).toFixed(2)} 2095 1330)`,
          );
        },
      },
    ];
  },
  openings: {},
  touch: { move: tossReels },
  habits: { blinkEvery: [2.4, 4.5], gagEvery: [2.2, 4], gags: [catchReels, checkOnYou] },
};

export const createHurryingMascot: CreateActor = (stage, art, random) =>
  new MascotActor(stage, art, hurry, random);
