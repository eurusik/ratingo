import { createFace } from '@/shared/ui/mascot/engine/head-parts';
import { HeavyLidEye, type HeavyLidShape } from '@/shared/ui/mascot/engine/heavy-lid-eye';
import { MascotActor, type CreateActor } from '@/shared/ui/mascot/engine/mascot-actor';
import { createContours, type Pose } from '@/shared/ui/mascot/engine/pose';
import { findPart, findParts, writeAttribute } from '@/shared/ui/mascot/engine/svg-part';
import { listen, lookAround, noticeYou, startSearching } from './search-moves';
import { POSE_FLEX, REST, type SearchKey } from './search-params';
import { armSkin, bodySkin, BREATH_HEIGHT, HEAD_PIVOT } from './search-skin';

const TAIL_ROOT = '1000 1800';

const EYE_LINES = { growth: 0.12, lineWidth: 21, shutWidth: 25 };

const EYES: readonly HeavyLidShape[] = [
  {
    ...EYE_LINES,
    open: [
      [1608, 888],
      [1709, 888],
      [1810, 888],
      [1911, 888],
    ],
    low: [
      [1608, 888],
      [1650, 1058],
      [1880, 1058],
      [1911, 888],
    ],
    shut: [
      [1614, 902],
      [1672, 990],
      [1848, 990],
      [1905, 902],
    ],
    crease: [
      [1911, 886],
      [1909, 852],
      [1884, 828],
    ],
    creaseCorner: 3,
    pupil: { cx: 1852, cy: 928, rx: 42, ry: 60 },
    facing: { cx: 1766, cy: 930 },
  },
  {
    ...EYE_LINES,
    open: [
      [2068, 882],
      [2140, 863],
      [2213, 844],
      [2285, 825],
    ],
    low: [
      [2068, 882],
      [2096, 1040],
      [2296, 996],
      [2285, 825],
    ],
    shut: [
      [2075, 895],
      [2118, 976],
      [2244, 950],
      [2281, 840],
    ],
    crease: [
      [2068, 880],
      [2062, 832],
      [2108, 784],
    ],
    creaseCorner: 0,
    pupil: { cx: 2235, cy: 904, rx: 34, ry: 52 },
    facing: { cx: 2176, cy: 912 },
  },
];

const flexibility = { rest: REST, flex: POSE_FLEX };

const search: Pose<SearchKey> = {
  rest: REST,
  flex: POSE_FLEX,
  sway(params, seconds, strength) {
    const wave = params.sweep * Math.sin(seconds * 1.7);
    params.breath += (strength * (1 - Math.cos(seconds * 2))) / 2;
    params.torch += 5.5 * wave;
    params.lookY += 11 * wave;
    params.head += 1.6 * wave;
    params.tail += strength * 2.2 * Math.sin(seconds * 1.1);
    params.foot += strength * 4 * Math.sin(seconds * 2.2);
  },
  assemble(art) {
    const pathsOf = (part: string) =>
      findParts(art, part).flatMap((group) => Array.from(group.querySelectorAll('path')));
    const face = findPart(art, 'face');
    const eyes = findParts(face, 'eye').map((eye, index) => new HeavyLidEye(eye, EYES[index]));
    const tails = findParts(art, 'tail');
    return [
      ...createContours(pathsOf('body'), flexibility, bodySkin),
      ...createContours(pathsOf('arm'), flexibility, armSkin),
      createFace<SearchKey>(face, {
        pivot: HEAD_PIVOT,
        lift: ({ breath }) => -BREATH_HEIGHT * breath,
      }),
      {
        draw({ blink, look, lookY, meet, tail }) {
          for (const eye of eyes) eye.draw({ blink, look, lookY, meet, frown: 0 });
          const turn = `rotate(${tail.toFixed(2)} ${TAIL_ROOT})`;
          for (const part of tails) writeAttribute(part, 'transform', turn);
        },
      },
    ];
  },
  openings: { greeting: startSearching },
  touch: { move: noticeYou },
  habits: { blinkEvery: [2.8, 5], gagEvery: [4, 7], gags: [listen, lookAround] },
};

export const createSearchMascot: CreateActor = (stage, art, random) =>
  new MascotActor(stage, art, search, random);
