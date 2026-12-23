import { createFace } from '@/shared/ui/mascot/engine/head-parts';
import { MascotActor, type CreateActor } from '@/shared/ui/mascot/engine/mascot-actor';
import { createContours, type Pose } from '@/shared/ui/mascot/engine/pose';
import { RoundEye, type RoundEyeShape } from '@/shared/ui/mascot/engine/round-eye';
import { findPart, findParts } from '@/shared/ui/mascot/engine/svg-part';
import { LEFT_EYELIDS, RIGHT_EYELIDS } from './offline-eyelids';
import { askViewer, puzzleOverPlug, scratchHead, studyPlug } from './offline-moves';
import { POSE_FLEX, REST, type OfflineKey } from './offline-params';
import { armSkin, bodySkin, HEAD_PIVOT, headLift } from './offline-skin';

const EYE_LINES = { growth: 0, lineWidth: 21.6, shutWidth: 23.6 };

const EYES: readonly RoundEyeShape[] = [
  {
    ...LEFT_EYELIDS,
    ...EYE_LINES,
    facing: { cx: 1466, cy: 990 },
    pupil: { cx: 1514, cy: 1004, rx: 46, ry: 57 },
    innerSide: 1,
  },
  {
    ...RIGHT_EYELIDS,
    ...EYE_LINES,
    facing: { cx: 1856, cy: 912 },
    pupil: { cx: 1903, cy: 922, rx: 43, ry: 52 },
    innerSide: -1,
  },
];

const flexibility = { rest: REST, flex: POSE_FLEX };

const offline: Pose<OfflineKey> = {
  rest: REST,
  flex: POSE_FLEX,
  sway(params, seconds, strength) {
    params.breath += (strength * (1 - Math.cos(seconds * 2))) / 2;
    params.tail += strength * (1 + Math.sin(seconds * 1.2) * 1.6);
    params.plug += strength * Math.sin(seconds * 1.4) * 0.9;
  },
  assemble(art) {
    const pathsOf = (part: string) =>
      findParts(art, part).flatMap((group) => Array.from(group.querySelectorAll('path')));
    const face = findPart(art, 'face');
    const eyes = findParts(face, 'eye').map((eye, index) => new RoundEye(eye, EYES[index]));
    return [
      ...createContours(pathsOf('body'), flexibility, bodySkin),
      ...createContours(pathsOf('arm'), flexibility, armSkin),
      createFace<OfflineKey>(face, { pivot: HEAD_PIVOT, lift: headLift }),
      ...eyes,
    ];
  },
  openings: { greeting: puzzleOverPlug },
  touch: { move: askViewer },
  habits: { blinkEvery: [2.4, 4.8], gagEvery: [6, 9], gags: [askViewer, scratchHead, studyPlug] },
};

export const createOfflineMascot: CreateActor = (stage, art, random) =>
  new MascotActor(stage, art, offline, random);
