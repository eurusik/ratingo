import { createMove, inTurn, type Step } from '@/shared/ui/mascot/engine/move';
import type { WaveKey } from './wave-params';

const SWING_SECONDS = 0.24;

function swingPaw(startsAt: number, swings: number): Step<WaveKey>[] {
  const steps = Array.from({ length: swings }, (_, index): Step<WaveKey>[] => {
    const at = startsAt + index * SWING_SECONDS;
    const side = index % 2 === 0 ? 1 : -1;
    return [
      [at, 'arm', side > 0 ? 9 : -3.5, SWING_SECONDS],
      [at + 0.06, 'wrist', side * 11, SWING_SECONDS],
    ];
  });
  const end = startsAt + swings * SWING_SECONDS;
  return [...steps.flat(), [end, 'arm', 0, 0.34], [end + 0.06, 'wrist', 0, 0.36]];
}

export const waveHello = createMove<WaveKey>(
  [
    [0, 'head', 4.5, 0.4],
    [0.05, 'earR', 7, 0.2, 'out'],
    [0.5, 'earR', 0, 0.4],
    ...swingPaw(0.1, 6),
    [0.7, 'tail', 6, 0.4],
    [1.1, 'tail', 0, 0.6],
    [1.7, 'blink', 1, 0.13],
    [1.86, 'blink', 0, 0.32],
    [1.7, 'head', 0, 0.6],
  ],
  { pause: 0.5 },
);

export const winkAtViewer = createMove<WaveKey>(
  [
    [0, 'head', -5.5, 0.45],
    [0.15, 'earL', -8, 0.16, 'out'],
    [0.5, 'wink', 1, 0.16],
    [0.62, 'arm', 5, 0.25],
    [0.95, 'arm', 0, 0.4],
    [1.02, 'wink', 0, 0.32],
    [0.95, 'earL', 0, 0.4],
    [1.55, 'head', 0, 0.6],
  ],
  { pause: 0.5 },
);

export const lookAround = createMove<WaveKey>(
  [
    [0, 'meet', 1, 0.36],
    [0, 'look', -34, 0.36],
    [0.05, 'head', -5, 0.6],
    [0.4, 'earL', -9, 0.14, 'out'],
    [0.6, 'earL', 0, 0.3],
    [1.3, 'blink', 1, 0.13],
    [1.44, 'look', 34, 0.01],
    [1.47, 'blink', 0, 0.32],
    [1.35, 'head', 5, 0.7],
    [1.9, 'earR', 9, 0.14, 'out'],
    [2.1, 'earR', 0, 0.3],
    [2.7, 'look', 0, 0.4],
    [2.7, 'meet', 0, 0.4],
    [2.7, 'head', 0, 0.6],
  ],
  { pause: 0.5 },
);

const glanceAway = createMove<WaveKey>([
  [0, 'meet', 1, 0.36],
  [0, 'look', -34, 0.36],
  [0.05, 'head', -6.5, 0.55],
  [0.8, 'meet', 0, 0.36],
  [0.8, 'look', 0, 0.36],
  [0.8, 'earL', -9, 0.14, 'out'],
  [0.98, 'earL', 0, 0.3],
]);

export const spotViewer = inTurn<WaveKey>([
  [0.5, glanceAway],
  [1.7, waveHello],
]);

export const WAVE_MOVES = { waveHello, winkAtViewer, lookAround, spotViewer };
