import { createFace, createMouth } from '@/shared/ui/mascot/engine/head-parts';
import { HeavyLidEye, type HeavyLidShape } from '@/shared/ui/mascot/engine/heavy-lid-eye';
import { MascotActor, type CreateActor } from '@/shared/ui/mascot/engine/mascot-actor';
import { createContours, type Layer, type Pose } from '@/shared/ui/mascot/engine/pose';
import { findPart, findParts, setShown, writeAttribute } from '@/shared/ui/mascot/engine/svg-part';
import { crashAndMutter, fightFilm, mutter, thumpTail, tugFilm, wriggleOut } from './grumpy-moves';
import { POSE_FLEX, REST, type GrumpyKey } from './grumpy-params';
import { BREATH_HEIGHT, HEAD_PIVOT, PAW_PIVOT, skin } from './grumpy-skin';

const EYE_LINES = { growth: -0.2, lineWidth: 22, shutWidth: 26 };

const EYES: readonly HeavyLidShape[] = [
  {
    ...EYE_LINES,
    open: [
      [1158, 987],
      [1250, 972],
      [1352, 955],
      [1454, 940],
    ],
    low: [
      [1158, 987],
      [1202, 1130],
      [1452, 1117],
      [1458, 942],
    ],
    shut: [
      [1160, 1000],
      [1212, 1090],
      [1398, 1078],
      [1450, 962],
    ],
    crease: [
      [1459, 942],
      [1457, 911],
      [1433, 890],
    ],
    creaseCorner: 3,
    facing: { cx: 1312, cy: 1006 },
    pupil: { cx: 1434, cy: 966, rx: 48, ry: 62 },
  },
  {
    ...EYE_LINES,
    open: [
      [1614, 919],
      [1700, 894],
      [1788, 869],
      [1873, 845],
    ],
    low: [
      [1614, 919],
      [1660, 1047],
      [1890, 1022],
      [1870, 848],
    ],
    shut: [
      [1622, 930],
      [1674, 1008],
      [1828, 990],
      [1866, 892],
    ],
    crease: [
      [1612, 918],
      [1606, 864],
      [1648, 828],
    ],
    creaseCorner: 0,
    facing: { cx: 1750, cy: 934 },
    pupil: { cx: 1853, cy: 890, rx: 43, ry: 60 },
  },
];

const FOREARM_BREATH_HEIGHT = 5.5;

type GrumpyLayer = Layer<GrumpyKey | 'fur'>;

const MOUTH = {
  shutBelow: 0.03,
  outline(open: number) {
    const drop = 74 * open * 1.25;
    const lip = 'M1464 1226C1490 1208 1530 1193 1560 1184C1595 1175 1635 1181 1659 1190';
    return `${lip}C${1664 - 8 * open} ${1190 + drop} ${1470 + 14 * open} ${1222 + drop} 1464 1226Z`;
  },
  tongueY: (open: number) => 1250 - 30 * Math.min(1, open / 0.4) + 74 * open * 0.6,
};

function createForearm(forearm: Element): GrumpyLayer {
  const lifted = findPart(forearm, 'lift');
  return {
    draw({ paw, breath }) {
      const isPushing = Math.abs(paw) > 0.02;
      setShown(forearm, isPushing);
      if (!isPushing) return;
      const lift = (-FOREARM_BREATH_HEIGHT * breath).toFixed(1);
      writeAttribute(forearm, 'transform', `translate(0 ${lift})`);
      writeAttribute(
        lifted,
        'transform',
        `rotate(${paw.toFixed(2)} ${PAW_PIVOT.x} ${PAW_PIVOT.y})`,
      );
    },
  };
}

function createTail(tail: Element): GrumpyLayer {
  return {
    draw({ tail: angle }) {
      writeAttribute(tail, 'transform', `rotate(${Math.max(0, angle).toFixed(2)} 738 2368)`);
    },
  };
}

const grumpy: Pose<GrumpyKey | 'fur'> = {
  rest: REST,
  flex: POSE_FLEX,
  sway(params, seconds, strength) {
    params.breath += (strength * (1 - Math.cos(seconds * 2.3))) / 2;
    params.tail += strength * (1 + Math.sin(seconds * 1.5));
    params.arm += strength * 0.5 * Math.sin(seconds * 2.3 - 0.6);
  },
  trail: { follower: 'fur', leader: 'head', strength: 2.2 },
  assemble(art) {
    const face = findPart(art, 'face');
    const eyes = findParts(face, 'eye').map((eye, index) => new HeavyLidEye(eye, EYES[index]));
    const paths = findParts(art, 'art').flatMap((part) =>
      Array.from(part.querySelectorAll('path:not([data-still])')),
    );
    return [
      ...createContours(paths, { rest: REST, flex: POSE_FLEX }, skin),
      createFace<GrumpyKey>(face, {
        pivot: HEAD_PIVOT,
        lift: ({ breath }) => -BREATH_HEIGHT * breath,
      }),
      {
        draw({ blink, look, meet, frown }) {
          for (const eye of eyes) eye.draw({ blink, look, lookY: 0, meet, frown });
        },
      },
      createMouth(findPart(art, 'jaw'), 'mutter', MOUTH),
      createForearm(findPart(art, 'fore')),
      createTail(findPart(art, 'tail')),
    ];
  },
  openings: { entrance: crashAndMutter, greeting: fightFilm },
  touch: { move: mutter },
  habits: {
    blinkEvery: [3, 5.5],
    gagEvery: [6, 9],
    gags: [wriggleOut, thumpTail, wriggleOut, tugFilm],
  },
};

export const createGrumpyMascot: CreateActor = (stage, art, random) =>
  new MascotActor(stage, art, grumpy, random);
