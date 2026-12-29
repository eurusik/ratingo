import { createMove } from '@/shared/ui/mascot/engine/move';
import { ACT, type StampKey } from './stamp-params';

const DOWN = { look: 100, lookY: 46 };
const UP = { look: 150, lookY: -15 };
const CLOSE = { look: 122, lookY: 54 };

export const greet = createMove<StampKey>(
  [
    [0, 'meet', 1, 0.4],
    [0.1, 'head', -2.4, 0.5, 'inOut'],
    [0.75, 'blink', 1, 0.16, 'line'],
    [1, 'blink', 0, 0.34, 'inOut'],
    [1.3, 'head', 0, 0.6, 'inOut'],
    [1.5, 'meet', 0, 0.45],
  ],
  { pause: 0.4 },
);

export const tidy = createMove<StampKey>(
  [
    [0, 'look', DOWN.look, 0.4, 'inOut'],
    [0, 'lookY', DOWN.lookY, 0.4, 'inOut'],
    [0.05, 'head', 1.6, 0.6, 'inOut'],
    [0.25, 'act', ACT.clasped, 0.75, 'inOut'],
    [1.02, 'act', ACT.inspecting, 1.5, 'inOut'],
    [1.4, 'look', UP.look, 0.6, 'inOut'],
    [1.4, 'lookY', UP.lookY, 0.6, 'inOut'],
    [1.45, 'head', -2.6, 0.9, 'inOut'],
    [1.85, 'smile', 1, 0.45, 'inOut'],
    [2.6, 'squint', 1, 0.36, 'inOut'],
    [3.3, 'squint', 0, 0.36, 'inOut'],
    [3.55, 'smile', 0, 0.4, 'inOut'],
    [3.6, 'act', ACT.breathing, 0.95, 'inOut'],
    [3.65, 'look', CLOSE.look, 0.55, 'inOut'],
    [3.65, 'lookY', CLOSE.lookY, 0.55, 'inOut'],
    [3.65, 'head', 1.4, 0.8, 'inOut'],
    [4.55, 'blow', 1, 0.26, 'inOut'],
    [4.55, 'breath', 1, 0.3, 'inOut'],
    [4.55, 'head', 2.8, 0.25, 'inOut'],
    [5, 'blow', 0, 0.2, 'inOut'],
    [5, 'breath', 0, 0.3, 'inOut'],
    [5, 'head', 1.2, 0.3, 'inOut'],
    [5.35, 'blow', 1, 0.26, 'inOut'],
    [5.35, 'breath', 1, 0.3, 'inOut'],
    [5.35, 'head', 3, 0.25, 'inOut'],
    [5.9, 'blow', 0, 0.22, 'inOut'],
    [5.9, 'breath', 0, 0.4, 'inOut'],
    [6.05, 'act', ACT.lowered, 1, 'inOut'],
    [7, 'act', ACT.polishing, 0.95, 'inOut'],
    [6.05, 'head', 0.8, 0.8, 'inOut'],
    [8.1, 'wipe', 9, 0.28, 'inOut'],
    [8.38, 'wipe', -7, 0.4, 'inOut'],
    [8.78, 'wipe', 9, 0.4, 'inOut'],
    [9.18, 'wipe', -7, 0.4, 'inOut'],
    [9.58, 'wipe', 0, 0.3, 'inOut'],
    [9.65, 'smile', 0.6, 0.4, 'inOut'],
    [10.25, 'act', ACT.done, 1.15, 'inOut'],
    [10.4, 'look', 0, 0.5, 'inOut'],
    [10.4, 'lookY', 0, 0.5, 'inOut'],
    [10.55, 'head', -1.8, 0.5, 'inOut'],
    [11.42, 'act', ACT.holding, 0.001, 'line'],
    [10.65, 'meet', 1, 0.4],
    [11.45, 'blink', 1, 0.16, 'line'],
    [11.65, 'blink', 0, 0.34, 'inOut'],
    [11.85, 'smile', 0, 0.5, 'inOut'],
    [11.85, 'head', 0, 0.6, 'inOut'],
    [12.05, 'meet', 0, 0.45],
  ],
  { pause: 0.6 },
);

export const pat = createMove<StampKey>(
  [
    [0, 'meet', 1, 0.4],
    [0, 'smack', 1, 0.42, 'inOut'],
    [0.5, 'press', 66, 0.13, 'in'],
    [0.5, 'head', 1.8, 0.14, 'inOut'],
    [0.68, 'press', -6, 0.22, 'out'],
    [0.66, 'head', 0, 0.25, 'inOut'],
    [0.98, 'press', 66, 0.13, 'in'],
    [0.98, 'head', 1.8, 0.14, 'inOut'],
    [0.95, 'smile', 0.8, 0.3, 'inOut'],
    [1.3, 'press', 0, 0.3, 'inOut'],
    [1.25, 'head', -1.6, 0.4, 'inOut'],
    [1.75, 'smack', 0, 0.5, 'inOut'],
    [2, 'smile', 0, 0.4, 'inOut'],
    [2, 'head', 0, 0.5, 'inOut'],
    [2.1, 'meet', 0, 0.45],
  ],
  { pause: 0.4 },
);

export const STAMP_MOVES = { greet, tidy, pat };
