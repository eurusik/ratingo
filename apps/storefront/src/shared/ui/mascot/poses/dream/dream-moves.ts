import { createMove } from '@/shared/ui/mascot/engine/move';
import type { DreamKey } from './dream-params';

export const daydream = createMove<DreamKey>(
  [
    [0.1, 'blink', 1, 0.6],
    [0.1, 'head', -5.5, 1],
    [0.2, 'breath', 1.3, 1],
    [0.3, 'hug', 26, 1],
    [0.3, 'tilt', -2.5, 1],
    [0.5, 'earL', -7, 0.7],
    [0.5, 'earR', 7, 0.7],
    [1.7, 'head', 4, 1.3],
    [1.6, 'breath', 0, 1.2],
    [1.7, 'hug', 8, 1.1],
    [3.2, 'blink', 0, 0.6],
    [3.2, 'head', 0, 0.9],
    [3.2, 'hug', 0, 0.8],
    [3.2, 'tilt', 0, 0.8],
    [3.2, 'earL', 0, 0.6],
    [3.2, 'earR', 0, 0.6],
  ],
  { pause: 0.6 },
);

export const admireTicket = createMove<DreamKey>(
  [
    [0, 'blink', 1, 0.16],
    [0.06, 'look', -10, 0.36],
    [0.06, 'lookY', 60, 0.36],
    [0.24, 'blink', 0, 0.36],
    [0.15, 'head', 4.5, 0.6],
    [0.35, 'hug', -34, 0.6],
    [0.35, 'tilt', 5, 0.6],
    [1.2, 'tilt', -4.5, 0.7],
    [2.0, 'tilt', 4, 0.7],
    [2.5, 'earR', -8, 0.1],
    [2.6, 'earR', 0, 0.3, 'out'],
    [2.9, 'blink', 1, 0.2],
    [2.96, 'look', 0, 0.36],
    [2.96, 'lookY', 0, 0.36],
    [3.2, 'blink', 0, 0.4],
    [2.95, 'head', -3, 0.7],
    [2.9, 'hug', 18, 0.6],
    [2.9, 'tilt', 0, 0.6],
    [3.7, 'hug', 0, 0.6],
    [3.7, 'head', 0, 0.7],
  ],
  { pause: 0.5 },
);

export const hideTicket = createMove<DreamKey>(
  [
    [0, 'earL', 9, 0.12, 'out'],
    [0, 'earR', -9, 0.12, 'out'],
    [0, 'squash', -0.03, 0.12, 'out'],
    [0.12, 'squash', 0, 0.22],
    [0.05, 'meet', 1, 0.36],
    [0.05, 'hug', 34, 0.28, 'back'],
    [0.05, 'tilt', -7, 0.3, 'back'],
    [0.05, 'lean', -34, 0.34],
    [0.08, 'head', 5, 0.4],
    [1.1, 'blink', 1, 0.14],
    [1.28, 'blink', 0, 0.32],
    [1.6, 'tilt', -4, 0.16],
    [1.76, 'tilt', -7, 0.18],
    [2.3, 'meet', 0, 0.5],
    [2.3, 'head', 0, 0.7],
    [2.3, 'hug', 0, 0.7],
    [2.3, 'tilt', 0, 0.7],
    [2.3, 'lean', 0, 0.8],
    [2.3, 'earL', 0, 0.4],
    [2.3, 'earR', 0, 0.4],
  ],
  { pause: 0.5 },
);

export const DREAM_MOVES = { daydream, admireTicket, hideTicket };
