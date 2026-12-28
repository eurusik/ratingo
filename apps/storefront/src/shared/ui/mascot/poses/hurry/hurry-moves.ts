import { createMove } from '@/shared/ui/mascot/engine/move';
import type { HurryKey } from './hurry-params';

export const catchReels = createMove<HurryKey>(
  [
    [0, 'stack', 1, 0.7],
    [0.25, 'lookY', 22, 0.4],
    [0.3, 'earL', 8, 0.16, 'out'],
    [0.3, 'earR', -8, 0.16, 'out'],
    [0.4, 'head', 3.5, 0.5],
    [0.7, 'stack', 2.1, 0.45],
    [1.05, 'carry', 1.1, 0.2, 'out'],
    [1.15, 'stack', -1.1, 0.34],
    [1.3, 'head', -2.5, 0.35],
    [1.25, 'carry', -0.4, 0.22],
    [1.49, 'stack', 0.5, 0.28],
    [1.47, 'carry', 0, 0.25],
    [1.77, 'stack', 0, 0.3],
    [1.7, 'head', 0, 0.5],
    [1.8, 'lookY', 0, 0.45],
    [1.8, 'earL', 0, 0.4],
    [1.8, 'earR', 0, 0.4],
  ],
  { pause: 0.4 },
);

export const checkOnYou = createMove<HurryKey>(
  [
    [0, 'meet', 1, 0.4],
    [0.05, 'head', -4, 0.5],
    [1, 'blink', 1, 0.13],
    [1.16, 'blink', 0, 0.3],
    [1.6, 'meet', 0, 0.45],
    [1.6, 'head', 0, 0.6],
  ],
  { pause: 0.4 },
);

export const tossReels = createMove<HurryKey>(
  [
    [0, 'carry', -0.9, 0.13],
    [0, 'squash', 0.05, 0.13, 'out'],
    [0.13, 'squash', -0.03, 0.12],
    [0.13, 'carry', 1.2, 0.14, 'out'],
    [0.15, 'toss', 1, 0.24, 'out'],
    [0.1, 'lookY', -14, 0.36],
    [0.1, 'earL', -9, 0.16, 'out'],
    [0.1, 'earR', 9, 0.16, 'out'],
    [0.3, 'carry', 0, 0.2],
    [0.42, 'toss', 0, 0.2, 'in'],
    [0.62, 'carry', -0.9, 0.08, 'out'],
    [0.62, 'squash', 0.045, 0.08, 'out'],
    [0.7, 'carry', 0.2, 0.16],
    [0.7, 'squash', 0, 0.2],
    [0.86, 'carry', 0, 0.16],
    [0.62, 'stack', 0.8, 0.14],
    [0.76, 'stack', -0.5, 0.2],
    [0.96, 'stack', 0, 0.24],
    [0.8, 'lookY', 0, 0.4],
    [0.75, 'earL', 0, 0.35],
    [0.75, 'earR', 0, 0.35],
  ],
  { pause: 0.3 },
);

export const HURRY_MOVES = { catchReels, checkOnYou, tossReels };
