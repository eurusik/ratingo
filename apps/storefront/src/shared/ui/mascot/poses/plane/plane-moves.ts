import { createMove, type Step } from '@/shared/ui/mascot/engine/move';
import { REST_ARM, THROW_ARM, type PlaneKey } from './plane-params';

export const throwPlane = createMove<PlaneKey>(
  [
    [0, 'watch', 1, 0.36],
    [0.35, 'throwArm', THROW_ARM.swungBack, 0.5],
    [0.35, 'head', -4, 0.5],
    [0.92, 'throwArm', THROW_ARM.thrown, 0.3, 'out'],
    [0.92, 'head', 3, 0.22, 'out'],
    [1.0, 'released', 1, 0.001],
    [1.0, 'flight', 0.85, 1.78, 'line'],
    [2.78, 'flight', 1, 0.9, 'out'],
    [1.65, 'throwArm', THROW_ARM.resting, 1.2],
    [1.25, 'head', -5, 0.5],
    [2.1, 'head', -1, 0.5],
    [2.7, 'head', 5, 0.7],
    [3.6, 'earR', 9, 0.1],
    [3.7, 'earR', -3, 0.1],
    [3.8, 'earR', 0, 0.2, 'out'],
    [4.05, 'blink', 1, 0.16],
    [4.35, 'blink', 0, 0.32],
    [4.5, 'watch', 0, 0.4],
    [4.5, 'head', 0, 0.6],
  ],
  { pause: 0.8 },
);

const readLine = (at: number, lookY: number): Step<PlaneKey>[] => [
  [at, 'look', -46, 0.36],
  [at, 'lookY', lookY, 0.36],
  [at + 0.4, 'look', -4, 0.65],
];

export const readLetter = createMove<PlaneKey>(
  [
    [0, 'look', -110, 0.4],
    [0, 'lookY', 86, 0.4],
    [0, 'head', -4, 0.5],
    [0.35, 'restArm', REST_ARM.holding, 1.5],
    [0.95, 'look', -30, 0.6],
    [0.95, 'lookY', 80, 0.6],
    [0.95, 'head', 3, 0.7],
    [1.6, 'flap', 1, 0.6],
    [1.6, 'throwArm', THROW_ARM.reaching, 0.8],
    [2.3, 'grab', 1, 0.2],
    [2.5, 'throwArm', THROW_ARM.reading, 1.15],
    ...readLine(3.6, 66),
    ...readLine(4.75, 76),
    ...readLine(5.9, 86),
    [4.4, 'earL', -8, 0.1],
    [4.5, 'earL', 3, 0.1],
    [4.6, 'earL', 0, 0.2, 'out'],
    [7.1, 'blink', 1, 0.24],
    [7.1, 'head', -2, 0.4],
    [7.5, 'head', 3, 0.35],
    [7.85, 'head', -1, 0.35],
    [8.1, 'blink', 0, 0.36],
    [8.1, 'look', -30, 0.4],
    [8.1, 'lookY', 80, 0.4],
    [8.3, 'throwArm', THROW_ARM.reaching, 1.1],
    [9.35, 'grab', 0, 0.2],
    [9.45, 'throwArm', THROW_ARM.resting, 0.8],
    [9.5, 'flap', 0, 0.55],
    [10.05, 'look', -110, 0.5],
    [10.05, 'head', -4, 0.6],
    [10.1, 'restArm', REST_ARM.leaning, 1.5],
    [11.4, 'look', 0, 0.5],
    [11.4, 'lookY', 0, 0.5],
    [11.4, 'head', 0, 0.6],
  ],
  { pause: 0.8 },
);

export const lookAtPlane = createMove<PlaneKey>(
  [
    [0, 'watch', 1, 0.4],
    [0, 'head', 5, 0.6],
    [0.9, 'earL', -8, 0.1],
    [1, 'earL', 3, 0.1],
    [1.1, 'earL', 0, 0.2, 'out'],
    [1.5, 'blink', 1, 0.16],
    [1.8, 'blink', 0, 0.32],
    [2.1, 'watch', 0, 0.4],
    [2.1, 'head', 0, 0.6],
  ],
  { pause: 0.5 },
);

export const waveHello = createMove<PlaneKey>(
  [
    [0, 'meet', 1, 0.36],
    [0, 'earL', -8, 0.12, 'out'],
    [0, 'earR', 8, 0.12, 'out'],
    [0, 'head', 3, 0.4],
    [0.05, 'throwArm', THROW_ARM.thrown, 0.6],
    [0.5, 'wave', 1, 0.5],
    [0.95, 'waveTilt', 20, 0.24],
    [1.19, 'waveTilt', -4, 0.28],
    [1.47, 'waveTilt', 20, 0.28],
    [1.75, 'waveTilt', 0, 0.28],
    [1.5, 'blink', 1, 0.16],
    [1.75, 'blink', 0, 0.32],
    [1.95, 'wave', 0, 0.5],
    [2.3, 'throwArm', THROW_ARM.resting, 0.9],
    [2.1, 'meet', 0, 0.4],
    [2.1, 'head', 0, 0.5],
    [2.1, 'earL', 0, 0.4],
    [2.1, 'earR', 0, 0.4],
  ],
  { pause: 0.4 },
);

export const PLANE_MOVES = { throwPlane, readLetter, lookAtPlane, waveHello };
