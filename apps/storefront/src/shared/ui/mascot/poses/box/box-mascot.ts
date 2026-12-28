import { createFace } from '@/shared/ui/mascot/engine/head-parts';
import { HeavyLidEye, type HeavyLidShape } from '@/shared/ui/mascot/engine/heavy-lid-eye';
import { MascotActor, type CreateActor } from '@/shared/ui/mascot/engine/mascot-actor';
import { createContours, type Pose } from '@/shared/ui/mascot/engine/pose';
import { findPart, findParts, setShown, writeAttribute } from '@/shared/ui/mascot/engine/svg-part';
import { guardBox, takeBlueTicket, takeLightTicket } from './box-moves';
import { POSE_FLEX, REST, type BoxKey } from './box-params';
import { armSkin, bodySkin, BREATH_HEIGHT, ELBOW, HEAD_PIVOT } from './box-skin';

const TAIL_ROOT = '800 1960';

const PAPER = { light: '#9FD8FF', blue: '#0485F7' };

const TICKET_SUNK = 500;

const EYE_LINES = { growth: 0.1, lineWidth: 21, shutWidth: 25 };

const EYES: readonly HeavyLidShape[] = [
  {
    ...EYE_LINES,
    open: [
      [1372, 824],
      [1470, 840],
      [1560, 856],
      [1655, 874],
    ],
    low: [
      [1372, 824],
      [1378, 1025],
      [1615, 1030],
      [1655, 874],
    ],
    shut: [
      [1382, 850],
      [1430, 960],
      [1580, 975],
      [1645, 890],
    ],
    crease: [
      [1655, 874],
      [1676, 846],
      [1658, 806],
    ],
    creaseCorner: 3,
    pupil: { cx: 1553, cy: 955, rx: 43, ry: 50 },
    facing: { cx: 1512, cy: 908 },
  },
  {
    ...EYE_LINES,
    open: [
      [1828, 902],
      [1905, 920],
      [1980, 932],
      [2064, 938],
    ],
    low: [
      [1828, 902],
      [1838, 1080],
      [2035, 1105],
      [2064, 938],
    ],
    shut: [
      [1832, 916],
      [1870, 1020],
      [2000, 1040],
      [2058, 960],
    ],
    crease: [
      [1828, 902],
      [1832, 836],
      [1896, 816],
    ],
    creaseCorner: 0,
    pupil: { cx: 1912, cy: 1010, rx: 41, ry: 47 },
    facing: { cx: 1946, cy: 978 },
  },
];

const flexibility = { rest: REST, flex: POSE_FLEX };

const box: Pose<BoxKey> = {
  rest: REST,
  flex: POSE_FLEX,
  sway(params, seconds, strength) {
    params.breath += (strength * (1 - Math.cos(seconds * 1.9))) / 2;
    params.reach += strength * 1.3 * Math.sin(seconds * 1.9);
    params.tail += strength * 2.6 * Math.sin(seconds * 1.3);
  },
  assemble(art) {
    const pathsOf = (part: string) =>
      findParts(art, part).flatMap((group) => Array.from(group.querySelectorAll('path')));
    const face = findPart(art, 'face');
    const eyes = findParts(face, 'eye').map((eye, index) => new HeavyLidEye(eye, EYES[index]));
    const tails = findParts(art, 'tail');
    const tickets = findParts(art, 'ticket');
    const papers = tickets.flatMap((part) =>
      Array.from(part.querySelectorAll(`[fill="${PAPER.light}"]`)),
    );
    return [
      ...createContours(pathsOf('body'), flexibility, bodySkin),
      ...createContours(pathsOf('arm'), flexibility, armSkin),
      createFace<BoxKey>(face, {
        pivot: HEAD_PIVOT,
        lift: ({ breath }) => -BREATH_HEIGHT * breath,
      }),
      {
        draw({ blink, look, lookY, meet, tail, reach, handX, handY, drop, paper }) {
          for (const eye of eyes) eye.draw({ blink, look, lookY, meet, frown: 0 });
          const turn = `rotate(${tail.toFixed(2)} ${TAIL_ROOT})`;
          for (const part of tails) writeAttribute(part, 'transform', turn);
          const fall = `translate(${handX.toFixed(1)} ${(handY + drop).toFixed(1)})`;
          const hold = `rotate(${reach.toFixed(2)} ${ELBOW.x} ${ELBOW.y})`;
          const color = paper > 0.5 ? PAPER.blue : PAPER.light;
          for (const sheet of papers) writeAttribute(sheet, 'fill', color);
          for (const part of tickets) {
            setShown(part, drop < TICKET_SUNK);
            writeAttribute(part, 'transform', `${fall} ${hold}`);
          }
        },
      },
    ];
  },
  openings: { greeting: takeBlueTicket },
  touch: { move: guardBox },
  habits: { blinkEvery: [3, 5.5], gagEvery: [8, 11], gags: [takeLightTicket, takeBlueTicket] },
};

export const createBoxMascot: CreateActor = (stage, art, random) =>
  new MascotActor(stage, art, box, random);
