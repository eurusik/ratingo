import { mixVertex, ramp, type Vertex } from '@/shared/ui/mascot/engine/geometry';
import { createFace } from '@/shared/ui/mascot/engine/head-parts';
import { MascotActor, type CreateActor } from '@/shared/ui/mascot/engine/mascot-actor';
import { createContours, type Layer, type Pose } from '@/shared/ui/mascot/engine/pose';
import { findPart, findParts, writeAttribute } from '@/shared/ui/mascot/engine/svg-part';
import { FlyingPlane } from './flying-plane';
import { createArms } from './plane-arms';
import { createEyes } from './plane-eyes';
import { lookAtPlane, readLetter, throwPlane, waveHello } from './plane-moves';
import { POSE_FLEX, REST, type PlaneKey } from './plane-params';
import { bodySkin, BREATH_HEIGHT, HEAD_PIVOT } from './plane-skin';

const TAIL_ROOT = '960 1980';

const FACE_MIDDLE: Vertex = [1600, 830];

const flexibility = { rest: REST, flex: POSE_FLEX };

function glanceTowards([x, y]: Vertex): Vertex {
  const [right, below] = [x - FACE_MIDDLE[0], y - FACE_MIDDLE[1]];
  const distance = Math.hypot(right, below) || 1;
  return [(right / distance) * 62 - 58, (below / distance) * 46 + 18];
}

function createScene(art: Element, face: Element): Layer<PlaneKey> {
  const drawArms = createArms(art);
  const drawEyes = createEyes(face);
  const plane = new FlyingPlane(art);

  return {
    draw(params) {
      const planeAt = plane.draw(drawArms(params), params);
      const { look: ownLook, lookY: ownLookY, meet, blink, watch } = params;
      const towardsPlane = glanceTowards(planeAt);
      const [look, lookY] = mixVertex([ownLook, ownLookY], towardsPlane, ramp(0, 1, watch));
      drawEyes({ look, lookY, meet }, blink);
    },
  };
}

const plane: Pose<PlaneKey> = {
  rest: REST,
  flex: POSE_FLEX,
  sway(params, seconds, strength) {
    params.breath += (strength * (1 - Math.cos(seconds * 1.9))) / 2;
    params.tail += strength * 2 * Math.sin(seconds * 1.2);
  },
  assemble(art) {
    const pathsOf = (part: string) =>
      findParts(art, part).flatMap((group) => Array.from(group.querySelectorAll('path')));
    const face = findPart(art, 'face');
    const tails = findParts(art, 'tail');
    return [
      ...createContours(pathsOf('body'), flexibility, bodySkin),
      createFace<PlaneKey>(face, {
        pivot: HEAD_PIVOT,
        lift: ({ breath }) => -BREATH_HEIGHT * breath,
      }),
      createScene(art, face),
      {
        draw({ tail }) {
          const wag = `rotate(${tail.toFixed(2)} ${TAIL_ROOT})`;
          for (const part of tails) writeAttribute(part, 'transform', wag);
        },
      },
    ];
  },
  openings: { greeting: throwPlane },
  touch: { move: waveHello },
  habits: { blinkEvery: [3, 5.5], gagEvery: [3, 5], gags: [readLetter, lookAtPlane] },
};

export const createPlaneMascot: CreateActor = (stage, art, random) =>
  new MascotActor(stage, art, plane, random);
