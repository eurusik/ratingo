import { lerp, rotateAround, type Point } from '@/shared/ui/mascot/engine/geometry';
import { createFace, createMouth } from '@/shared/ui/mascot/engine/head-parts';
import { HeavyLidEye, type HeavyLidShape } from '@/shared/ui/mascot/engine/heavy-lid-eye';
import { MascotActor, type CreateActor } from '@/shared/ui/mascot/engine/mascot-actor';
import { createContours, type Layer, type Pose } from '@/shared/ui/mascot/engine/pose';
import { findPart, findParts, setShown, writeAttribute } from '@/shared/ui/mascot/engine/svg-part';
import { guardPopcorn, nibble, startWithSnack } from './calm-moves';
import { POSE_FLEX, REST, type CalmKey } from './calm-params';
import {
  bendBody,
  BUCKET_BREATH,
  BUCKET_PIVOT,
  bucketDrop,
  bucketTilt,
  HEAD_BREATH,
  HEAD_PIVOT,
  popcornSkin,
  PULL_DISTANCE,
  weighBody,
  weighChest,
  weighLimb,
} from './calm-skin';

const EYE_LINES = { growth: 0.12, lineWidth: 21, shutWidth: 25 };

const EYES: readonly HeavyLidShape[] = [
  {
    ...EYE_LINES,
    open: [
      [1688, 600],
      [1780, 594],
      [1872, 585],
      [1964, 577],
    ],
    low: [
      [1688, 600],
      [1734, 760],
      [1966, 740],
      [1964, 577],
    ],
    shut: [
      [1692, 612],
      [1740, 702],
      [1900, 704],
      [1958, 596],
    ],
    crease: [
      [1964, 577],
      [1960, 552],
      [1939, 529],
    ],
    creaseCorner: 3,
    pupil: { cx: 1792, cy: 607, rx: 41, ry: 60 },
  },
  {
    ...EYE_LINES,
    open: [
      [2110, 562],
      [2180, 549],
      [2250, 536],
      [2320, 524],
    ],
    low: [
      [2110, 562],
      [2138, 715],
      [2343, 677],
      [2320, 524],
    ],
    shut: [
      [2116, 574],
      [2150, 660],
      [2284, 648],
      [2314, 544],
    ],
    crease: [
      [2108, 560],
      [2100, 515],
      [2146, 478],
    ],
    creaseCorner: 0,
    pupil: { cx: 2186, cy: 566, rx: 35, ry: 53 },
  },
];

const ELBOW: Point = { x: 2600, y: 1385 };

const KERNEL: Point = { x: 2250, y: 873 };

const LIPS: Point = { x: 2042, y: 893 };

const CHEST_SEGMENT_LENGTH = 15;

const MOUTH = {
  shutBelow: 0.02,
  outline(open: number) {
    const drop = 134 * open;
    const left = 1946 + 12 * open;
    const right = 2140 - 12 * open;
    const lip = `M${left} 842C1985 846 2030 826 2073 819C2092 824 2110 832 ${right} 838`;
    const jaw = `C${right + 6} ${838 + drop * 0.9} ${left + 16} ${842 + drop} ${left} 842Z`;
    return lip + jaw;
  },
  tongueY: (open: number) => 848 + 134 * open * 0.74,
};

function createSnackingArm(arm: Element, kernel: Element): Layer<CalmKey> {
  return {
    draw({ arm: angle, armLength, breath, head, toss, eaten }) {
      const size = 1 + armLength;
      writeAttribute(
        arm,
        'transform',
        `translate(${ELBOW.x} ${ELBOW.y}) rotate(${angle.toFixed(2)}) scale(${size.toFixed(4)}) translate(${-ELBOW.x} ${-ELBOW.y})`,
      );
      setShown(kernel, eaten < 0.5);
      if (eaten >= 0.5) return;
      const paw = {
        x: ELBOW.x + (KERNEL.x - ELBOW.x) * size,
        y: ELBOW.y + (KERNEL.y - HEAD_BREATH * breath - ELBOW.y) * size,
      };
      rotateAround(paw, angle, ELBOW.x, ELBOW.y);
      const lips = { x: LIPS.x, y: LIPS.y - HEAD_BREATH * breath };
      rotateAround(lips, head, HEAD_PIVOT.x, HEAD_PIVOT.y);
      const x = lerp(paw.x, lips.x, toss);
      const y = lerp(paw.y, lips.y, toss) - 60 * toss * (1 - toss);
      const turn = angle - 40 * toss;
      const kernelSize = size - 0.5 * toss * toss;
      writeAttribute(
        kernel,
        'transform',
        `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(1)}) scale(${kernelSize.toFixed(3)}) translate(${-KERNEL.x} ${-KERNEL.y})`,
      );
    },
  };
}

function createBucket(bucket: Element): Layer<CalmKey> {
  return {
    draw(params) {
      const x = (-PULL_DISTANCE * params.pull).toFixed(1);
      const y = (bucketDrop(params) - BUCKET_BREATH * params.breath).toFixed(1);
      const tilt = bucketTilt(params).toFixed(2);
      writeAttribute(
        bucket,
        'transform',
        `translate(${x} ${y}) rotate(${tilt} ${BUCKET_PIVOT.x} ${BUCKET_PIVOT.y})`,
      );
    },
  };
}

const flexibility = { rest: REST, flex: POSE_FLEX };

const calm: Pose<CalmKey> = {
  rest: REST,
  flex: POSE_FLEX,
  sway(params, seconds, strength) {
    params.breath += (strength * (1 - Math.cos(seconds * 1.9))) / 2;
    params.tail += strength * 1.2 * (1 + Math.sin(seconds * 0.95));
  },
  assemble(art) {
    const body = findPart(art, 'art');
    const face = findPart(art, 'face');
    const eyes = findParts(face, 'eye').map((eye, index) => new HeavyLidEye(eye, EYES[index]));
    const arm = findPart(art, 'arm');
    const bucket = findPart(art, 'bucket');
    const chest = findParts(body, 'chest');
    const torso = Array.from(body.querySelectorAll('path')).filter((path) => !chest.includes(path));
    const limbs = [
      ...arm.querySelectorAll('path'),
      ...Array.from(findPart(art, 'grab').querySelectorAll('path')).filter(
        (path) => !bucket.contains(path),
      ),
    ];
    return [
      ...createContours(torso, flexibility, { weigh: weighBody, bend: bendBody }),
      ...createContours(
        chest,
        flexibility,
        { weigh: weighChest, bend: bendBody },
        CHEST_SEGMENT_LENGTH,
      ),
      ...createContours(limbs, flexibility, { weigh: weighLimb, bend: bendBody }),
      ...createContours(Array.from(bucket.querySelectorAll('path')), flexibility, popcornSkin),
      createFace<CalmKey>(face, {
        pivot: HEAD_PIVOT,
        lift: ({ breath }) => -HEAD_BREATH * breath,
      }),
      {
        draw({ blink, look }) {
          for (const eye of eyes) eye.draw({ blink, look, lookY: 0, meet: 0, frown: 0 });
        },
      },
      createMouth(findPart(art, 'mouth'), 'mouth', MOUTH),
      createBucket(bucket),
      createSnackingArm(arm, findPart(art, 'kernel')),
    ];
  },
  openings: { greeting: startWithSnack },
  touch: { move: guardPopcorn },
  habits: { blinkEvery: [2.6, 5], gagEvery: [7, 11], gags: [nibble] },
};

export const createCalmMascot: CreateActor = (stage, art, random) =>
  new MascotActor(stage, art, calm, random);
