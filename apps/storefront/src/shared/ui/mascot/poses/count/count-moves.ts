import { createMove, type Step } from '@/shared/ui/mascot/engine/move';
import type { CountKey } from './count-params';

type Finger = 'first' | 'second' | 'third';

const TOUCHES: Record<
  Finger,
  { reachX: number; reachY: number; palm: number; wrist: number; look: number }
> = {
  first: { reachX: 34, reachY: 6, palm: -5, wrist: 0, look: 4 },
  second: { reachX: 38, reachY: -30, palm: -12, wrist: -10, look: 7 },
  third: { reachX: 42, reachY: -36, palm: -18, wrist: -22, look: 10 },
};

function tapFinger(finger: Finger, at: number): Step<CountKey>[] {
  const { reachX, reachY, palm, wrist, look } = TOUCHES[finger];
  return [
    [at, 'reachX', reachX - 38, 0.3],
    [at, 'reachY', reachY + 8, 0.3],
    [at, 'palm', palm, 0.34],
    [at, 'wrist', wrist, 0.34],
    [at, 'look', look, 0.36],
    [at + 0.31, 'reachX', reachX, 0.12, 'in'],
    [at + 0.31, 'reachY', reachY, 0.12, 'in'],
    [at + 0.38, finger, 1, 0.12, 'out'],
    [at + 0.38, 'head', 2.2, 0.12, 'out'],
    [at + 0.52, 'head', 0, 0.24],
    [at + 0.54, finger, 0, 0.26, 'back'],
  ];
}

export const countFingers = createMove<CountKey>(
  [
    ...tapFinger('first', 0.1),
    ...tapFinger('second', 0.85),
    ...tapFinger('third', 1.6),
    [2.42, 'reachX', 0, 0.4],
    [2.42, 'reachY', 0, 0.4],
    [2.42, 'palm', 4, 0.4],
    [2.42, 'wrist', 0, 0.4],
    [2.5, 'look', -60, 0.36],
    [2.5, 'lookY', -62, 0.36],
    [2.55, 'head', -5, 0.5],
    [2.7, 'earR', 9, 0.1],
    [2.8, 'earR', -3, 0.1],
    [2.9, 'earR', 0, 0.2, 'out'],
    [3.3, 'blink', 1, 0.14],
    [3.34, 'look', 0, 0.36],
    [3.34, 'lookY', 0, 0.36],
    [3.52, 'blink', 0, 0.32],
    [3.3, 'head', 5, 0.16],
    [3.46, 'head', -5, 0.18],
    [3.64, 'head', 4, 0.18],
    [3.82, 'head', 0, 0.3],
    [3.4, 'palm', 0, 0.4],
    ...tapFinger('first', 4.1),
    ...tapFinger('second', 4.8),
    ...tapFinger('third', 5.5),
    [6.3, 'reachX', 0, 0.5],
    [6.3, 'reachY', 0, 0.5],
    [6.3, 'palm', 0, 0.5],
    [6.3, 'wrist', 0, 0.5],
    [6.3, 'look', 0, 0.4],
  ],
  { pause: 0.6 },
);

export const doubtFingers = createMove<CountKey>(
  [
    [0, 'head', -5, 0.6],
    [0.1, 'palm', -7, 0.5],
    [0.1, 'look', 20, 0.36],
    [0.6, 'first', 1, 0.18],
    [0.78, 'second', 1, 0.18],
    [0.96, 'third', 1, 0.18],
    [1.1, 'first', 0, 0.22, 'back'],
    [1.28, 'second', 0, 0.22, 'back'],
    [1.46, 'third', 0, 0.22, 'back'],
    [1.9, 'blink', 1, 0.14],
    [2.06, 'blink', 0, 0.32],
    [2.3, 'head', 0, 0.6],
    [2.3, 'palm', 0, 0.6],
    [2.3, 'look', 0, 0.4],
  ],
  { pause: 0.5 },
);

export const loseCount = createMove<CountKey>(
  [
    [0, 'earL', -9, 0.12, 'out'],
    [0, 'earR', 9, 0.12, 'out'],
    [0, 'reachX', 14, 0.12, 'out'],
    [0, 'reachY', -34, 0.14, 'out'],
    [0, 'first', 0.5, 0.1],
    [0, 'second', 0.5, 0.1],
    [0, 'third', 0.5, 0.1],
    [0.12, 'first', 0, 0.3, 'back'],
    [0.12, 'second', 0, 0.3, 'back'],
    [0.12, 'third', 0, 0.3, 'back'],
    [0.05, 'meet', 1, 0.36],
    [0.05, 'head', -5, 0.36],
    [0.7, 'blink', 0.42, 0.4],
    [1.5, 'head', 4, 0.18],
    [1.68, 'head', -4, 0.18],
    [1.86, 'head', 0, 0.3],
    [1.6, 'blink', 1, 0.12],
    [1.64, 'meet', 0, 0.36],
    [1.8, 'blink', 0, 0.32],
    [1.7, 'earL', 0, 0.3],
    [1.7, 'earR', 0, 0.3],
    [1.7, 'reachX', 0, 0.4],
    [1.7, 'reachY', 0, 0.4],
    ...tapFinger('first', 2.3),
    [3.1, 'reachX', 0, 0.5],
    [3.1, 'reachY', 0, 0.5],
    [3.1, 'palm', 0, 0.5],
    [3.1, 'look', 0, 0.4],
  ],
  { pause: 0.4 },
);

export const COUNT_MOVES = { countFingers, doubtFingers, loseCount };
