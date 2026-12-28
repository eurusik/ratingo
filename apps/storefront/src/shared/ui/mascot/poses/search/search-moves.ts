import { createMove, inTurn } from '@/shared/ui/mascot/engine/move';
import type { SearchKey } from './search-params';

export const lookAround = createMove<SearchKey>(
  [
    [0, 'sweep', 0, 0.4],
    [0.1, 'torch', -9, 0.75],
    [0.05, 'lookY', -16, 0.6],
    [0.15, 'head', -3, 0.75],
    [0.3, 'tail', 4, 0.9],
    [1.35, 'torch', 8, 1.15],
    [1.3, 'lookY', 14, 0.9],
    [1.4, 'head', 3.5, 1.1],
    [1.6, 'tail', -3, 1.1],
    [2.85, 'blink', 1, 0.14],
    [3.02, 'blink', 0, 0.3],
    [3.2, 'torch', 0, 0.9],
    [3.2, 'lookY', 0, 0.8],
    [3.25, 'head', 0, 0.9],
    [3.3, 'tail', 0, 1],
    [3.6, 'sweep', 1, 0.8],
  ],
  { pause: 0.4 },
);

export const listen = createMove<SearchKey>(
  [
    [0, 'sweep', 0, 0.3],
    [0.1, 'earL', 9, 0.16, 'out'],
    [0.16, 'earR', -9, 0.16, 'out'],
    [0.25, 'look', -84, 0.45],
    [0.4, 'head', -5, 0.6],
    [0.5, 'finger', -5, 0.5],
    [1.3, 'earL', -4, 0.14],
    [1.44, 'earL', 9, 0.16],
    [1.9, 'blink', 1, 0.14],
    [2.08, 'blink', 0, 0.3],
    [2.5, 'look', 0, 0.5],
    [2.55, 'head', 0, 0.7],
    [2.6, 'finger', 0, 0.6],
    [2.6, 'earL', 0, 0.45],
    [2.6, 'earR', 0, 0.45],
    [2.8, 'sweep', 1, 0.8],
  ],
  { pause: 0.4 },
);

export const noticeYou = createMove<SearchKey>(
  [
    [0, 'sweep', 0, 0.2],
    [0, 'earL', 8, 0.12, 'out'],
    [0, 'earR', -8, 0.12, 'out'],
    [0, 'squash', -0.03, 0.12, 'out'],
    [0.12, 'squash', 0, 0.2],
    [0.05, 'torch', 7, 0.35],
    [0.05, 'meet', 1, 0.36],
    [0.1, 'head', -4, 0.4],
    [0.6, 'finger', -6, 0.22],
    [0.82, 'finger', 0, 0.22],
    [1.04, 'finger', -6, 0.22],
    [1.26, 'finger', 0, 0.24],
    [1.6, 'blink', 1, 0.14],
    [1.78, 'blink', 0, 0.3],
    [2.2, 'meet', 0, 0.5],
    [2.2, 'head', 0, 0.6],
    [2.2, 'torch', 0, 0.7],
    [2.2, 'earL', 0, 0.4],
    [2.2, 'earR', 0, 0.4],
    [2.5, 'sweep', 1, 0.8],
  ],
  { pause: 0.5 },
);

export const startSearching = inTurn<SearchKey>([[0.5, lookAround]]);

export const SEARCH_MOVES = { lookAround, listen, noticeYou, startSearching };
