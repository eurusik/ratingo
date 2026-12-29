import type { Vertex } from '@/shared/ui/mascot/engine/geometry';
import { createFace } from '@/shared/ui/mascot/engine/head-parts';
import { MascotActor, type CreateActor } from '@/shared/ui/mascot/engine/mascot-actor';
import { createContours, type Layer, type Pose } from '@/shared/ui/mascot/engine/pose';
import { findPart, findParts, writeAttribute } from '@/shared/ui/mascot/engine/svg-part';
import { SolidStamp } from './solid-stamp';
import { createArms } from './stamp-arms';
import { createEyes, createLips } from './stamp-face';
import { stampIn } from './stamp-grip';
import { greet, pat, tidy } from './stamp-moves';
import { POSE_FLEX, REST, type StampKey } from './stamp-params';
import { bodySkin, BREATH_HEIGHT, HEAD_PIVOT } from './stamp-skin';

const TAIL_ROOT = '1050 2060';
const SQUINT = 0.2;

const flexibility = { rest: REST, flex: POSE_FLEX };

function createScene(art: Element, face: Element): Layer<StampKey> {
  const { drawLeft, drawRight } = createArms(art);
  const drawEyes = createEyes(face);
  const drawLips = createLips(face);
  const stamp = new SolidStamp(art);

  return {
    draw(params) {
      const bend = ([x, y]: Vertex): Vertex => {
        const point = { x, y };
        bodySkin.bend(params, { ...bodySkin.weigh(x, y), earL: 0, earR: 0, head: 0 }, point);
        return [point.x, point.y];
      };
      const right = drawRight(params, bend);
      const left = drawLeft(params, bend);
      stamp.draw(stampIn({ left, right }, params.act, params.smack));
      const { look, lookY, meet, blink, squint } = params;
      drawEyes({ look, lookY, meet }, Math.max(blink, squint * SQUINT));
      drawLips(params);
    },
  };
}

const stamp: Pose<StampKey> = {
  rest: REST,
  flex: POSE_FLEX,
  sway(params, seconds, strength) {
    params.breath += (strength * (1 - Math.cos(seconds * 1.9))) / 2;
    params.tail += strength * 2 * Math.sin(seconds * 1.2);
  },
  assemble(art) {
    const pathsOf = (part: string) =>
      findParts(art, part).flatMap((group) =>
        Array.from(group.querySelectorAll('path:not([data-part])')),
      );
    const face = findPart(art, 'face');
    const tails = findParts(art, 'tail');
    return [
      ...createContours(pathsOf('body'), flexibility, bodySkin),
      createFace<StampKey>(face, {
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
  openings: { greeting: greet },
  touch: { move: pat },
  habits: { blinkEvery: [3, 5.5], gagEvery: [3, 5], gags: [tidy] },
};

export const createStampMascot: CreateActor = (stage, art, random) =>
  new MascotActor(stage, art, stamp, random);
