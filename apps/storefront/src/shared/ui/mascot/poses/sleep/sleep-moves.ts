import { createMove, shutterSteps, type Step } from '@/shared/ui/mascot/engine/move';
import { GRAIN_INDEXES, type GrainIndex, type SleepKey } from './sleep-params';

function hop(at: number, index: GrainIndex, height: number): Step<SleepKey>[] {
  const key = `hop${index}` as const;
  return [
    [at, key, height, 0.11, 'out'],
    [at + 0.11, key, 0, 0.13, 'in'],
    [at + 0.24, key, height * 0.3, 0.07, 'out'],
    [at + 0.31, key, 0, 0.08, 'in'],
  ];
}

const SPILL_STARTS: Record<GrainIndex, number> = { 0: 0.52, 1: 0.72, 2: 0.98 };

export const flopDown = createMove<SleepKey>(
  [
    [0.2, 'show', 1, 0.14],
    [0.3, 'y', 0, 0.18, 'in'],
    [0.48, 'squash', 0.07, 0.08, 'out'],
    [0.56, 'squash', -0.02, 0.15],
    [0.71, 'squash', 0, 0.2],
    [0.46, 'earL', 9, 0.08],
    [0.54, 'earL', -3, 0.12],
    [0.66, 'earL', 0, 0.3],
    [0.46, 'earR', -9, 0.08],
    [0.54, 'earR', 3, 0.12],
    [0.66, 'earR', 0, 0.3],
    [1.7, 'mouth', 1.2, 0.5],
    [2.35, 'mouth', 0, 0.5],
    ...GRAIN_INDEXES.flatMap((index): Step<SleepKey>[] => [
      [SPILL_STARTS[index], `spill${index}`, 0, 0.46, 'line'],
      ...hop(SPILL_STARTS[index] + 0.46, index, 0.7),
    ]),
  ],
  { startsFrom: { y: -0.13, show: 0, spill0: 1, spill1: 1, spill2: 1 }, pause: 0.8 },
);

export const peek = createMove<SleepKey>(
  [
    [0, 'earR', -8, 0.1, 'out'],
    [0, 'earL', 8, 0.1, 'out'],
    [0.3, 'blink', 0, 0.4],
    [0.3, 'head', -1.6, 0.4],
    [0.9, 'look', 26, 0.2],
    [1.9, 'look', -14, 0.25],
    [2.4, 'blink', 0.55, 0.5],
    [3, 'blink', 0.4, 0.2],
    [3.3, 'blink', 1, 0.5],
    [3.3, 'head', 0, 0.7],
    [3.4, 'earR', 0, 0.5],
    [3.4, 'earL', 0, 0.5],
    [4, 'look', 0, 0.01],
  ],
  { pause: 1 },
);

const MUMBLES = Array.from({ length: 6 }, (_, index) => ({
  at: 0.2 + index * 0.25,
  open: index % 2 ? 0.7 : 1.25,
}));

export const grumble = createMove<SleepKey>(
  [
    [0, 'blink', 1, 0.18],
    [0.2, 'look', 0, 0.01],
    [0, 'earL', -12, 0.16, 'out'],
    [0, 'earR', 12, 0.16, 'out'],
    [1.75, 'earL', 0, 0.4],
    [1.75, 'earR', 0, 0.4],
    [0, 'head', -5, 0.22, 'out'],
    [0.3, 'head', 3.5, 0.16],
    [0.46, 'head', -3.5, 0.16],
    [0.62, 'head', 3, 0.16],
    [0.78, 'head', -1.5, 0.16],
    [1.7, 'head', 0, 0.55],
    ...hop(1.16, 0, 0.8),
    ...hop(1.18, 1, 1),
    ...hop(1.2, 2, 0.7),
    ...MUMBLES.flatMap(({ at, open }): Step<SleepKey>[] => [
      [at, 'mouth', open, 0.11],
      [at + 0.11, 'mouth', -0.7, 0.13],
    ]),
    [1.75, 'mouth', 0, 0.2],
  ],
  { pause: 0.6 },
);

export const chewInDream = createMove<SleepKey>(
  shutterSteps<SleepKey>('mouth', 0, 4, { every: 0.32, open: -1, openFor: 0.15, shutFor: 0.16 }),
  { isBackground: true },
);

export const SLEEP_MOVES = { flopDown, peek, grumble, chewInDream };
