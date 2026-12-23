import { MascotActor, type CreateActor } from '@/shared/ui/mascot/engine/mascot-actor';
import { createContours, type Pose } from '@/shared/ui/mascot/engine/pose';
import { findParts, writeAttribute } from '@/shared/ui/mascot/engine/svg-part';
import { cheer, giggle, hopWithJoy, jumpOut } from './joy-moves';
import { POSE_FLEX, REST, type JoyKey } from './joy-params';
import { armSkin, bodySkin } from './joy-skin';

const TAIL_ROOT = '960 2330';

const flexibility = { rest: REST, flex: POSE_FLEX };

const joy: Pose<JoyKey> = {
  rest: REST,
  flex: POSE_FLEX,
  sway(params, seconds, strength) {
    params.breath += (strength * (1 - Math.cos(seconds * 2.4))) / 2;
    params.tail += strength * Math.sin(seconds * 1.6) * 1.8;
    params.armL += strength * Math.sin(seconds * 2.4) * 1.2;
    params.armR -= strength * Math.sin(seconds * 2.4) * 1.2;
  },
  assemble(art) {
    const pathsOf = (part: string) =>
      findParts(art, part).flatMap((group) => Array.from(group.querySelectorAll('path')));
    const tails = findParts(art, 'tail');
    return [
      ...createContours(pathsOf('body'), flexibility, bodySkin),
      ...createContours(pathsOf('arm'), flexibility, armSkin),
      {
        draw({ tail }) {
          const turn = `rotate(${tail.toFixed(2)} ${TAIL_ROOT})`;
          for (const part of tails) writeAttribute(part, 'transform', turn);
        },
      },
    ];
  },
  openings: { entrance: jumpOut },
  touch: { move: hopWithJoy },
  habits: { gagEvery: [4.5, 7.5], gags: [cheer, giggle] },
};

export const createJoyfulMascot: CreateActor = (stage, art, random) =>
  new MascotActor(stage, art, joy, random);
