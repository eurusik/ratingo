import { createMove } from '@/shared/ui/mascot/engine/move';
import type { BoxKey } from './box-params';

const takeTicket = (paper: number) =>
  createMove<BoxKey>(
    [
      [0, 'look', 4, 0.36],
      [0, 'head', 4, 0.6],
      [0, 'reach', 40, 0.75],
      [0, 'handX', 24, 0.75],
      [0, 'handY', 46, 0.75],
      [0.7, 'drop', 520, 0.4, 'in'],
      [1.1, 'reach', 34, 0.2],
      [1.3, 'reach', 41, 0.22],
      [1.52, 'reach', 35, 0.2],
      [1.72, 'reach', 41, 0.22],
      [1.2, 'handX', 48, 0.24],
      [1.44, 'handX', 4, 0.28],
      [1.72, 'handX', 24, 0.22],
      [1.3, 'earL', -8, 0.1],
      [1.4, 'earL', 3, 0.1],
      [1.5, 'earL', 0, 0.2, 'out'],
      [1.6, 'paper', paper, 0.01],
      [1.76, 'drop', 0, 0.3, 'out'],
      [2.15, 'reach', -13, 0.75, 'back'],
      [2.15, 'handX', 0, 0.6],
      [2.15, 'handY', 0, 0.6],
      [2.2, 'head', -4, 0.7],
      [2.3, 'look', 16, 0.36],
      [2.3, 'lookY', -30, 0.36],
      [3.2, 'blink', 1, 0.24],
      [3.2, 'earL', -6, 0.2],
      [3.2, 'earR', 6, 0.2],
      [3.3, 'head', -6, 0.4],
      [3.7, 'head', -3, 0.5],
      [4.3, 'blink', 0, 0.4],
      [4.3, 'earL', 0, 0.3],
      [4.3, 'earR', 0, 0.3],
      [4.5, 'reach', 0, 0.6],
      [4.5, 'head', 0, 0.6],
      [4.5, 'look', 0, 0.36],
      [4.5, 'lookY', 0, 0.36],
    ],
    { pause: 0.8 },
  );

export const takeBlueTicket = takeTicket(1);

export const takeLightTicket = takeTicket(0);

export const guardBox = createMove<BoxKey>(
  [
    [0, 'earL', -9, 0.12, 'out'],
    [0, 'earR', 9, 0.12, 'out'],
    [0, 'reach', 27, 0.34, 'back'],
    [0, 'handX', 12, 0.3],
    [0, 'handY', 24, 0.3],
    [0.05, 'meet', 1, 0.36],
    [0.05, 'head', 4, 0.4],
    [0.6, 'blink', 0.4, 0.34],
    [1.3, 'head', 6, 0.2],
    [1.5, 'head', 4, 0.2],
    [1.9, 'blink', 1, 0.14],
    [1.94, 'meet', 0, 0.36],
    [2.1, 'blink', 0, 0.34],
    [2, 'head', 0, 0.5],
    [2, 'reach', 0, 0.6],
    [2, 'handX', 0, 0.6],
    [2, 'handY', 0, 0.6],
    [2, 'earL', 0, 0.4],
    [2, 'earR', 0, 0.4],
  ],
  { pause: 0.4 },
);

export const BOX_MOVES = { takeBlueTicket, takeLightTicket, guardBox };
