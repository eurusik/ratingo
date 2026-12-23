import { createMove, inTurn, type Step } from '@/shared/ui/mascot/engine/move';
import type { OfflineKey } from './offline-params';

const SCRATCH_SECONDS = 0.17;

function scratch(startsAt: number, strokes: number): Step<OfflineKey>[] {
  const steps = Array.from({ length: strokes }, (_, index): Step<OfflineKey> => [
    startsAt + index * SCRATCH_SECONDS,
    'scratch',
    index % 2 === 0 ? 38 : -28,
    SCRATCH_SECONDS,
  ]);
  return [...steps, [startsAt + strokes * SCRATCH_SECONDS, 'scratch', 0, 0.3]];
}

function shakePlug(startsAt: number): Step<OfflineKey>[] {
  return [
    [startsAt, 'plug', 6, 0.14],
    [startsAt + 0.14, 'plug', -3, 0.15],
    [startsAt + 0.29, 'plug', 6, 0.15],
    [startsAt + 0.44, 'plug', -3, 0.15],
    [startsAt + 0.59, 'plug', 0, 0.3],
  ];
}

export const scratchHead = createMove<OfflineKey>(
  [
    [0, 'head', -4.5, 0.45],
    [0, 'meet', 0.5, 0.4],
    [0.05, 'lookY', -14, 0.4],
    ...scratch(0.3, 7),
    [0.5, 'earL', -7, 0.2],
    [1.1, 'earL', 0, 0.4],
    [1.2, 'blink', 1, 0.13],
    [1.36, 'blink', 0, 0.32],
    [1.75, 'head', 0, 0.6],
    [1.75, 'lookY', 0, 0.4],
    [1.75, 'meet', 0, 0.4],
  ],
  { pause: 0.5 },
);

export const studyPlug = createMove<OfflineKey>(
  [
    [0, 'plug', -3, 0.5],
    [0.05, 'head', 3, 0.5],
    [0.3, 'doubt', -0.26, 0.3],
    [0.3, 'earR', 8, 0.2, 'out'],
    ...shakePlug(0.8),
    [1.6, 'blink', 1, 0.13],
    [1.76, 'blink', 0, 0.32],
    [1.7, 'earR', 0, 0.4],
    [2.1, 'head', 0, 0.6],
    [2.2, 'doubt', -0.14, 0.4],
  ],
  { pause: 0.5 },
);

export const askViewer = createMove<OfflineKey>(
  [
    [0, 'meet', 1, 0.38],
    [0.1, 'head', -5, 0.5],
    [0.3, 'earL', -13, 0.35],
    [0.3, 'earR', 13, 0.35],
    [0.35, 'plug', 7, 0.45],
    [0.95, 'blink', 1, 0.13],
    [1.11, 'blink', 0, 0.32],
    [1.7, 'plug', 0, 0.6],
    [1.75, 'head', 0, 0.6],
    [1.75, 'earL', 0, 0.5],
    [1.75, 'earR', 0, 0.5],
    [1.8, 'meet', 0, 0.4],
  ],
  { pause: 0.5 },
);

export const puzzleOverPlug = inTurn<OfflineKey>([
  [0.6, studyPlug],
  [3.6, scratchHead],
]);

export const OFFLINE_MOVES = { scratchHead, studyPlug, askViewer, puzzleOverPlug };
