import { createFace } from '@/shared/ui/mascot/engine/head-parts';
import { MascotActor, type CreateActor } from '@/shared/ui/mascot/engine/mascot-actor';
import { createContours, type Pose } from '@/shared/ui/mascot/engine/pose';
import { RoundEye, type RoundEyeShape } from '@/shared/ui/mascot/engine/round-eye';
import { findPart, findParts } from '@/shared/ui/mascot/engine/svg-part';
import { LEFT_EYELIDS, RIGHT_EYELIDS } from './wave-eyelids';
import { lookAround, spotViewer, waveHello, winkAtViewer } from './wave-moves';
import { POSE_FLEX, REST, type WaveKey } from './wave-params';
import { armSkin, bodySkin, HEAD_PIVOT, headLift } from './wave-skin';

const EYE_LINES = { growth: 0, lineWidth: 21.6, shutWidth: 23.6 };

const LEFT_PUPIL = { cx: 1276, cy: 1025, rx: 54, ry: 70 };

const RIGHT_PUPIL = { cx: 1685, cy: 890, rx: 55, ry: 71 };

const EYES: readonly RoundEyeShape[] = [
  {
    ...LEFT_EYELIDS,
    ...EYE_LINES,
    facing: { cx: 1253, cy: 1026 },
    pupil: LEFT_PUPIL,
    innerSide: 1,
  },
  {
    ...RIGHT_EYELIDS,
    ...EYE_LINES,
    facing: { cx: 1708, cy: 872 },
    pupil: RIGHT_PUPIL,
    innerSide: -1,
  },
];

const flexibility = { rest: REST, flex: POSE_FLEX };

const wave: Pose<WaveKey> = {
  rest: REST,
  flex: POSE_FLEX,
  sway(params, seconds, strength) {
    params.breath += (strength * (1 - Math.cos(seconds * 2))) / 2;
    params.tail += strength * (1 + Math.sin(seconds * 1.2) * 1.6);
    params.wrist += strength * Math.sin(seconds * 2 - 0.6) * 1.2;
  },
  assemble(art) {
    const pathsOf = (part: string) =>
      findParts(art, part).flatMap((group) => Array.from(group.querySelectorAll('path')));
    const face = findPart(art, 'face');
    const [leftEye, rightEye] = findParts(face, 'eye').map(
      (eye, index) => new RoundEye(eye, EYES[index]),
    );
    return [
      ...createContours(pathsOf('body'), flexibility, bodySkin),
      ...createContours(pathsOf('arm'), flexibility, armSkin),
      createFace<WaveKey>(face, { pivot: HEAD_PIVOT, lift: headLift }),
      leftEye,
      {
        draw: (params) => rightEye.draw({ ...params, blink: Math.max(params.blink, params.wink) }),
      },
    ];
  },
  openings: { greeting: spotViewer },
  touch: { move: waveHello },
  habits: { blinkEvery: [2.4, 4.8], gagEvery: [6, 9], gags: [winkAtViewer, lookAround, waveHello] },
};

export const createWavingMascot: CreateActor = (stage, art, random) =>
  new MascotActor(stage, art, wave, random);
