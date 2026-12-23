import { createMove, type Step } from '@/shared/ui/mascot/engine/move';
import type { GrumpyKey } from './grumpy-params';

export const dropIntoFrame = createMove<GrumpyKey>(
  [
    [0.2, 'show', 1, 0.12],
    [0.28, 'y', 0, 0.19, 'in'],
    [0.2, 'arm', -4, 0.25],
    [0.47, 'squash', 0.08, 0.08, 'out'],
    [0.55, 'squash', -0.025, 0.15],
    [0.7, 'squash', 0, 0.2],
    [0.47, 'arm', 6, 0.1, 'out'],
    [0.57, 'arm', -3, 0.15],
    [0.72, 'arm', 2, 0.15],
    [0.87, 'arm', 0, 0.25],
    [0.47, 'tail', 6, 0.1, 'out'],
    [0.57, 'tail', 0, 0.2],
    [0.46, 'earL', 10, 0.08],
    [0.54, 'earL', -4, 0.12],
    [0.66, 'earL', 0, 0.3],
    [0.46, 'earR', -10, 0.08],
    [0.54, 'earR', 4, 0.12],
    [0.66, 'earR', 0, 0.3],
    [1.3, 'blink', 1, 0.13],
    [1.44, 'meet', 1, 0.01],
    [1.47, 'blink', 0, 0.25],
    [1.4, 'frown', 1, 0.3],
    [1.3, 'head', -3, 0.4],
    [2.9, 'blink', 1, 0.14],
    [3.05, 'meet', 0, 0.01],
    [3.09, 'blink', 0, 0.25],
    [2.9, 'frown', 0, 0.4],
    [2.9, 'head', 0, 0.5],
  ],
  { startsFrom: { y: -0.16, show: 0 }, pause: 0.6 },
);

const SYLLABLES = [
  { at: 0.35, open: 0.4, length: 0.15 },
  { at: 0.55, open: 0.7, length: 0.2 },
  { at: 0.8, open: 0.32, length: 0.13 },
  { at: 0.96, open: 0.58, length: 0.17 },
  { at: 1.25, open: 0.36, length: 0.13 },
  { at: 1.41, open: 0.65, length: 0.2 },
];

export const mutter = createMove<GrumpyKey>(
  [
    [0, 'blink', 1, 0.12],
    [0.13, 'meet', 1, 0.01],
    [0.16, 'blink', 0, 0.22],
    [0.1, 'frown', 1, 0.25],
    [0, 'earL', -13, 0.2, 'out'],
    [0, 'earR', 13, 0.2, 'out'],
    ...SYLLABLES.flatMap(({ at, open, length }): Step<GrumpyKey>[] => [
      [at, 'mutter', open, length * 0.5],
      [at + length * 0.55, 'mutter', 0.12, length * 0.55],
    ]),
    [1.63, 'mutter', 0, 0.1],
    [1.75, 'head', -6, 0.16],
    [1.91, 'head', 5.5, 0.2],
    [2.11, 'head', -5.5, 0.2],
    [2.31, 'head', 4.5, 0.2],
    [2.51, 'head', -2.5, 0.2],
    [2.71, 'head', 0, 0.3],
    [1.75, 'blink', 1, 0.14],
    [2.6, 'meet', 0, 0.01],
    [2.75, 'blink', 0, 0.28],
    [2.75, 'frown', 0, 0.5],
    [2.75, 'earL', 0, 0.4],
    [2.75, 'earR', 0, 0.4],
  ],
  { pause: 0.5 },
);

export const tugFilm = createMove<GrumpyKey>(
  [
    [0, 'frown', 1, 0.25],
    [0, 'arm', -4, 0.3],
    [0.32, 'arm', 11, 0.13],
    [0.46, 'arm', -3, 0.13],
    [0.6, 'arm', 11, 0.13],
    [0.74, 'arm', -3, 0.13],
    [0.88, 'arm', 9, 0.13],
    [1.02, 'arm', 0, 0.32],
    [1.7, 'blink', 1, 0.3],
    [2.3, 'meet', 1, 0.01],
    [2.45, 'blink', 0.2, 0.35],
    [3.6, 'blink', 1, 0.14],
    [3.75, 'meet', 0, 0.01],
    [3.8, 'blink', 0, 0.28],
    [3.6, 'frown', 0, 0.5],
  ],
  { pause: 0.5 },
);

const TAIL_THUMPS = [
  { at: 0.1, height: 6 },
  { at: 0.62, height: 6 },
  { at: 1.14, height: 9 },
];

export const thumpTail = createMove<GrumpyKey>(
  TAIL_THUMPS.flatMap(({ at, height }): Step<GrumpyKey>[] => [
    [at, 'tail', height, 0.28, 'out'],
    [at + 0.3, 'tail', 0, 0.1, 'in'],
    [at + 0.4, 'tail', 1.2, 0.05, 'out'],
    [at + 0.45, 'tail', 0, 0.06, 'in'],
  ]),
  { pause: 0.6 },
);

export const wriggleOut = createMove<GrumpyKey>(
  [
    [0, 'frown', 1, 0.3],
    [0.25, 'blink', 1, 0.3],
    [0.3, 'paw', -4.5, 0.6],
    [0.95, 'paw', -6.5, 0.7],
    [0.9, 'squash', -0.02, 0.7],
    [1.95, 'paw', 0, 0.14, 'in'],
    [1.95, 'squash', 0.03, 0.13, 'in'],
    [2.09, 'squash', 0, 0.3],
    [2.1, 'frown', 0, 0.4],
    [2.2, 'meet', 1, 0.01],
    [2.5, 'blink', 0.25, 0.4],
    [3.7, 'blink', 1, 0.14],
    [3.85, 'meet', 0, 0.01],
    [3.9, 'blink', 0, 0.28],
  ],
  { pause: 0.5 },
);

export const GRUMPY_MOVES = { dropIntoFrame, mutter, tugFilm, thumpTail, wriggleOut };
