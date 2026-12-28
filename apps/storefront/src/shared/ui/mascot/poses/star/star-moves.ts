import { createMove, type Step } from '@/shared/ui/mascot/engine/move';
import type { StarKey } from './star-params';

function swingStar(at: number, count: number, half: number, reach: number): Step<StarKey>[] {
  return Array.from({ length: count }, (_, index) => index).flatMap((index): Step<StarKey>[] => {
    const side = index % 2 === 0 ? -1 : 1;
    const starts = at + index * half;
    return [
      [starts, 'arm', side < 0 ? -reach : reach * 0.6, half],
      [starts + half * 0.22, 'wrist', side * reach * 0.9, half],
      [starts, 'head', side * 2.4, half],
      [starts, 'rise', 30, half * 0.5, 'out'],
      [starts + half * 0.5, 'rise', 0, half * 0.5, 'in'],
    ];
  });
}

const calmDown = (at: number): Step<StarKey>[] => [
  [at, 'arm', 0, 0.5],
  [at + 0.12, 'wrist', 0, 0.55, 'back'],
  [at, 'head', 0, 0.5],
];

export const waveStar = createMove<StarKey>(
  [
    ...swingStar(0.1, 6, 0.42, 13),
    ...calmDown(2.64),
    [0.9, 'blink', 1, 0.14],
    [1.06, 'blink', 0, 0.32],
  ],
  { pause: 0.5 },
);

export const standTiptoe = createMove<StarKey>(
  [
    [0, 'rise', -12, 0.2],
    [0.2, 'rise', 58, 0.4, 'back'],
    [0.2, 'arm', -7, 0.4],
    [0.2, 'head', -4, 0.4],
    [0.3, 'look', 12, 0.36],
    [0.3, 'lookY', -14, 0.36],
    [0.7, 'wrist', 9, 0.13],
    [0.83, 'wrist', -9, 0.16],
    [0.99, 'wrist', 9, 0.16],
    [1.15, 'wrist', -9, 0.16],
    [1.31, 'wrist', 0, 0.24, 'out'],
    [0.8, 'earL', -8, 0.1],
    [0.9, 'earL', 3, 0.1],
    [1, 'earL', 0, 0.2, 'out'],
    [1.7, 'rise', -8, 0.24, 'in'],
    [1.94, 'rise', 0, 0.26, 'out'],
    [1.7, 'arm', 0, 0.4],
    [1.7, 'head', 0, 0.4],
    [1.7, 'look', 0, 0.36],
    [1.7, 'lookY', 0, 0.36],
  ],
  { pause: 0.5 },
);

export const cheerYou = createMove<StarKey>(
  [
    [0, 'meet', 1, 0.36],
    [0, 'earL', -9, 0.12, 'out'],
    [0, 'earR', 9, 0.12, 'out'],
    [0, 'paw', 5, 0.3],
    ...swingStar(0.05, 8, 0.24, 15),
    ...calmDown(2),
    [1.2, 'blink', 1, 0.14],
    [1.36, 'blink', 0, 0.32],
    [2.2, 'meet', 0, 0.5],
    [2.2, 'paw', 0, 0.4],
    [2.1, 'earL', 0, 0.4],
    [2.1, 'earR', 0, 0.4],
  ],
  { pause: 0.4 },
);

export const STAR_MOVES = { waveStar, standTiptoe, cheerYou };
