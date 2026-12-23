import { createMove, shutterSteps } from '@/shared/ui/mascot/engine/move';
import type { CalmKey } from './calm-params';

const CHEWING = { every: 0.36, open: 0.34, openFor: 0.16, shutFor: 0.17 };

export const peekOverCard = createMove<CalmKey>(
  [
    [0.25, 'y', 0.74, 0.22, 'back'],
    [0.55, 'earL', -8, 0.07],
    [0.62, 'earL', 0, 0.2],
    [0.7, 'earR', 8, 0.07],
    [0.77, 'earR', 0, 0.2],
    [0.95, 'y', 0.46, 0.24, 'back'],
    [1.2, 'look', -17, 0.12],
    [1.5, 'look', 34, 0.14],
    [1.85, 'look', 0, 0.2],
    [1.9, 'y', -0.2, 0.24, 'out'],
    [2.12, 'front', 1, 0.01],
    [2.16, 'y', 0, 0.17, 'in'],
    [2.33, 'squash', 0.08, 0.07, 'out'],
    [2.4, 'squash', -0.025, 0.13],
    [2.53, 'squash', 0, 0.16],
    [2.36, 'tail', 5, 0.1],
    [2.46, 'tail', 0, 0.4],
    [2.75, 'blink', 1, 0.14],
    [2.95, 'blink', 0, 0.25],
  ],
  { startsFrom: { y: 1.02, front: 0 }, pause: 0.6 },
);

export const nibble = createMove<CalmKey>(
  [
    [0, 'look', 26, 0.2],
    [0.05, 'head', 2.4, 0.45],
    [0.1, 'arm', -10.5, 0.5],
    [0.1, 'armLength', 0.1, 0.5],
    [0.2, 'mouth', 1, 0.34, 'out'],
    [0.62, 'toss', 1, 0.2],
    [0.82, 'eaten', 1, 0.01],
    [0.83, 'mouth', 0, 0.15],
    [0.9, 'toss', 0, 0.01],
    [0.95, 'armLength', 0, 0.4],
    [1, 'arm', -30, 0.6],
    [1, 'look', -14, 0.35],
    [1, 'head', 0.6, 0.5],
    ...shutterSteps<CalmKey>('mouth', 1.08, 4, CHEWING),
    [1.42, 'stir', 1, 0.2, 'out'],
    [1.46, 'rock', 1, 0.14],
    [1.5, 'dig', 1, 0.14, 'out'],
    [1.6, 'rock', -1, 0.16],
    [1.64, 'dig', -0.4, 0.12],
    [1.66, 'stir', 0.35, 0.14],
    [1.7, 'arm', -26.5, 0.13],
    [1.76, 'dig', 0.8, 0.13],
    [1.76, 'rock', 1, 0.15],
    [1.82, 'stir', 1.1, 0.14],
    [1.83, 'arm', -30.5, 0.13],
    [1.88, 'eaten', 0, 0.01],
    [1.9, 'dig', 0, 0.3],
    [1.91, 'rock', -0.8, 0.16],
    [2.02, 'stir', -0.25, 0.2],
    [2.05, 'arm', 0, 0.75],
    [2.07, 'rock', 0.4, 0.16],
    [2.1, 'look', 0, 0.5],
    [2.1, 'head', 0, 0.6],
    [2.22, 'stir', 0, 0.25],
    [2.23, 'rock', 0, 0.2],
  ],
  { pause: 0.4 },
);

export const guardPopcorn = createMove<CalmKey>(
  [
    [0, 'look', 34, 0.12],
    [0, 'earL', 7, 0.1, 'out'],
    [0, 'earR', -7, 0.1, 'out'],
    [0.35, 'blink', 0.38, 0.25],
    [0.75, 'pull', 1, 0.55, 'back'],
    [0.75, 'head', -2.2, 0.5],
    [1.5, 'look', -8, 0.2],
    ...shutterSteps<CalmKey>('mouth', 1.5, 4, CHEWING),
    [2.1, 'look', 34, 0.2],
    [2.7, 'blink', 1, 0.16],
    [2.95, 'blink', 0, 0.3],
    [3.1, 'pull', 0, 0.8],
    [3.1, 'head', 0, 0.8],
    [3.1, 'look', 0, 0.5],
    [3.1, 'earL', 0, 0.4],
    [3.1, 'earR', 0, 0.4],
  ],
  { pause: 0.8 },
);

export const CALM_MOVES = { peekOverCard, nibble, guardPopcorn };
