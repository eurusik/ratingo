import { createFace } from '@/shared/ui/mascot/engine/head-parts';
import { MascotActor, type CreateActor } from '@/shared/ui/mascot/engine/mascot-actor';
import { createContours, type Pose } from '@/shared/ui/mascot/engine/pose';
import { RoundEye, type RoundEyeShape } from '@/shared/ui/mascot/engine/round-eye';
import { findPart, findParts } from '@/shared/ui/mascot/engine/svg-part';
import { LEFT_EYELIDS, RIGHT_EYELIDS } from './curious-eyelids';
import { lookAround, noticeViewer, peekIntoBucket, checkBucket } from './curious-moves';
import { POSE_FLEX, REST, type CuriousKey } from './curious-params';
import { HEAD_PIVOT, headLift, NOD_DEPTH, skin } from './curious-skin';

const EYE_LINES = { growth: 0.12, lineWidth: 21.6, shutWidth: 23.6 };

const EYES: readonly RoundEyeShape[] = [
  {
    ...LEFT_EYELIDS,
    ...EYE_LINES,
    facing: { cx: 1555, cy: 974 },
    pupil: { cx: 1535, cy: 1058, rx: 45, ry: 48 },
    innerSide: 1,
  },
  {
    ...RIGHT_EYELIDS,
    ...EYE_LINES,
    facing: { cx: 1986, cy: 1150 },
    pupil: { cx: 1966, cy: 1230, rx: 44, ry: 47 },
    innerSide: -1,
  },
];

const curious: Pose<CuriousKey> = {
  rest: REST,
  flex: POSE_FLEX,
  sway(params, seconds, strength) {
    params.breath += (strength * (1 - Math.cos(seconds * 2.1))) / 2;
    params.tail += strength * (1 + Math.sin(seconds * 1.3) * 1.6);
  },
  assemble(art) {
    const paths = Array.from(findPart(art, 'art').querySelectorAll('path'));
    const face = findPart(art, 'face');
    const eyes = findParts(face, 'eye').map((eye, index) => new RoundEye(eye, EYES[index]));
    return [
      ...createContours(paths, { rest: REST, flex: POSE_FLEX }, skin),
      createFace<CuriousKey>(face, {
        pivot: HEAD_PIVOT,
        lift: headLift,
        nod: ({ nod }) => NOD_DEPTH * nod,
      }),
      ...eyes,
    ];
  },
  openings: { greeting: checkBucket },
  touch: { move: noticeViewer },
  habits: { blinkEvery: [2.2, 4.6], gagEvery: [6, 9], gags: [lookAround, peekIntoBucket] },
};

export const createCuriousMascot: CreateActor = (stage, art, random) =>
  new MascotActor(stage, art, curious, random);
