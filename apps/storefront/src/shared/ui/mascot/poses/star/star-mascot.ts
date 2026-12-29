import { placePupil } from '@/shared/ui/mascot/engine/eye-parts';
import { createFace } from '@/shared/ui/mascot/engine/head-parts';
import { MascotActor, type CreateActor } from '@/shared/ui/mascot/engine/mascot-actor';
import { ramp } from '@/shared/ui/mascot/engine/geometry';
import { createContours, type Pose } from '@/shared/ui/mascot/engine/pose';
import { RoundEye, type RoundEyeShape } from '@/shared/ui/mascot/engine/round-eye';
import {
  findPart,
  findParts,
  writeAttribute,
  writeNumber,
} from '@/shared/ui/mascot/engine/svg-part';
import { LEFT_EYELIDS, RIGHT_EYELIDS } from './star-eyelids';
import { cheerYou, standTiptoe, waveStar } from './star-moves';
import { POSE_FLEX, REST, type StarKey } from './star-params';
import { bodyLift, bodySkin, cheekArmSkin, HEAD_PIVOT, wandSkin } from './star-skin';

const TAIL_ROOT = '1110 2180';

const TAIL_LIFT = 0.4;

const SHINE_SIZE = 20;

const OPEN_LID = 0.24;

const EYE_LINES = { growth: 0, lineWidth: 21.6, shutWidth: 23.6 };

const EYES: readonly RoundEyeShape[] = [
  {
    ...LEFT_EYELIDS,
    ...EYE_LINES,
    facing: { cx: 1398, cy: 984 },
    pupil: { cx: 1445, cy: 950, rx: 65, ry: 73 },
    innerSide: 1,
  },
  {
    ...RIGHT_EYELIDS,
    ...EYE_LINES,
    facing: { cx: 1752, cy: 842 },
    pupil: { cx: 1787, cy: 806, rx: 65, ry: 74 },
    innerSide: -1,
  },
];

const SHINES = [
  { dx: -2, dy: -37 },
  { dx: -10, dy: -32 },
];

const flexibility = { rest: REST, flex: POSE_FLEX };

const star: Pose<StarKey> = {
  rest: REST,
  flex: POSE_FLEX,
  sway(params, seconds, strength) {
    params.breath += (strength * (1 - Math.cos(seconds * 2.4))) / 2;
    params.arm += strength * 1.6 * Math.sin(seconds * 1.6);
    params.wrist += strength * 3.4 * Math.sin(seconds * 1.6 - 0.8);
    params.tail += strength * 3.4 * Math.sin(seconds * 2.4);
  },
  assemble(art) {
    const pathsOf = (part: string) =>
      findParts(art, part).flatMap((group) => Array.from(group.querySelectorAll('path')));
    const face = findPart(art, 'face');
    const eyes = findParts(face, 'eye').map((eye, index) => new RoundEye(eye, EYES[index]));
    const shines = findParts(face, 'shine');
    const tails = findParts(art, 'tail');
    return [
      ...createContours(pathsOf('body'), flexibility, bodySkin),
      ...createContours(pathsOf('wand'), flexibility, wandSkin),
      ...createContours(pathsOf('arm'), flexibility, cheekArmSkin),
      createFace<StarKey>(face, { pivot: HEAD_PIVOT, lift: bodyLift }),
      {
        draw(params) {
          const { blink, look, lookY, meet, tail } = params;
          for (const eye of eyes) eye.draw({ blink, look, lookY, meet, lid: OPEN_LID, doubt: 0 });
          shines.forEach((shine, index) => {
            const { pupil, facing } = EYES[index];
            const { dx, dy } = SHINES[index];
            const { cx, cy } = placePupil(pupil, facing, { look, lookY, meet }, 1);
            const size = SHINE_SIZE * (1 - ramp(0.5, 0.8, blink));
            writeNumber(shine, 'cx', cx + dx);
            writeNumber(shine, 'cy', cy + dy);
            writeNumber(shine, 'rx', size);
            writeNumber(shine, 'ry', size);
          });
          const lift = (bodyLift(params) * TAIL_LIFT).toFixed(1);
          const wag = `translate(0 ${lift}) rotate(${tail.toFixed(2)} ${TAIL_ROOT})`;
          for (const part of tails) writeAttribute(part, 'transform', wag);
        },
      },
    ];
  },
  openings: { greeting: waveStar },
  touch: { move: cheerYou },
  habits: { blinkEvery: [2.6, 5], gagEvery: [3, 5.5], gags: [standTiptoe, waveStar] },
};

export const createStarMascot: CreateActor = (stage, art, random) =>
  new MascotActor(stage, art, star, random);
