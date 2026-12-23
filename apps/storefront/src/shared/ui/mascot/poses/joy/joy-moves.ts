import { createMove, type Step } from '@/shared/ui/mascot/engine/move';
import type { JoyKey } from './joy-params';

const PUMP_SECONDS = 0.26;

function pumpArms(startsAt: number, pumps: number): Step<JoyKey>[] {
  const steps = Array.from({ length: pumps }, (_, index): Step<JoyKey>[] => {
    const at = startsAt + index * PUMP_SECONDS;
    const side = index % 2 === 0 ? 1 : -1;
    return [
      [at, 'armL', side > 0 ? 7 : -11, PUMP_SECONDS],
      [at, 'armR', side > 0 ? 11 : -7, PUMP_SECONDS],
      [at, 'head', side * 4, PUMP_SECONDS],
      [at, 'tail', side > 0 ? 3 : -6, PUMP_SECONDS],
    ];
  });
  const end = startsAt + pumps * PUMP_SECONDS;
  return [
    ...steps.flat(),
    [end, 'armL', 0, 0.36],
    [end, 'armR', 0, 0.36],
    [end, 'head', 0, 0.4],
    [end, 'tail', 0, 0.5],
  ];
}

function chuckle(startsAt: number, count: number): Step<JoyKey>[] {
  return Array.from({ length: count }, (_, index) => startsAt + index * 0.26).flatMap(
    (at, index): Step<JoyKey>[] => [
      [at, 'laugh', -0.8, 0.12],
      [at + 0.13, 'laugh', index === count - 1 ? 0 : 0.35, 0.12],
    ],
  );
}

function hop(startsAt: number, height: number): Step<JoyKey>[] {
  return [
    [startsAt, 'squash', 0.07, 0.11, 'out'],
    [startsAt + 0.11, 'squash', -0.04, 0.1],
    [startsAt + 0.11, 'y', -height, 0.2, 'out'],
    [startsAt + 0.31, 'y', 0, 0.17, 'in'],
    [startsAt + 0.48, 'squash', 0.065, 0.07, 'out'],
    [startsAt + 0.55, 'squash', -0.02, 0.13],
    [startsAt + 0.68, 'squash', 0, 0.15],
  ];
}

export const jumpOut = createMove<JoyKey>(
  [
    [0.2, 'y', -0.24, 0.34, 'out'],
    [0.5, 'front', 1, 0.01],
    [0.54, 'y', 0, 0.2, 'in'],
    [0.74, 'squash', 0.09, 0.07, 'out'],
    [0.81, 'squash', -0.03, 0.13],
    [0.94, 'squash', 0, 0.16],
    [0.2, 'armL', 9, 0.3],
    [0.2, 'armR', -9, 0.3],
    [0.55, 'armL', -8, 0.2],
    [0.55, 'armR', 8, 0.2],
    ...pumpArms(0.85, 5),
    ...chuckle(0.9, 5),
  ],
  { startsFrom: { y: 1.02, front: 0 }, pause: 0.6 },
);

export const cheer = createMove<JoyKey>(
  [
    ...pumpArms(0, 6),
    ...chuckle(0.05, 6),
    [0.1, 'wrists', 9, 0.3],
    [0.5, 'wrists', -7, 0.35],
    [0.95, 'wrists', 9, 0.35],
    [1.5, 'wrists', 0, 0.4],
  ],
  { pause: 0.5 },
);

export const giggle = createMove<JoyKey>(
  [
    [0, 'head', -3.5, 0.4],
    [0.1, 'earL', -9, 0.2, 'out'],
    [0.1, 'earR', 9, 0.2, 'out'],
    ...chuckle(0.15, 6),
    [0.2, 'armL', -4, 0.4],
    [0.2, 'armR', -1.5, 0.4],
    [1.3, 'earL', 0, 0.4],
    [1.3, 'earR', 0, 0.4],
    [1.5, 'armL', 0, 0.5],
    [1.5, 'armR', 0, 0.5],
    [1.5, 'head', 0, 0.5],
  ],
  { pause: 0.5 },
);

export const hopWithJoy = createMove<JoyKey>(
  [
    ...hop(0, 0.13),
    [0.1, 'armL', 9, 0.18],
    [0.1, 'armR', -9, 0.18],
    [0.34, 'armL', -9, 0.16],
    [0.34, 'armR', 9, 0.16],
    [0.6, 'armL', 0, 0.35],
    [0.6, 'armR', 0, 0.35],
    [0.12, 'earL', 8, 0.14],
    [0.12, 'earR', -8, 0.14],
    [0.45, 'earL', 0, 0.35],
    [0.45, 'earR', 0, 0.35],
    [0.12, 'tail', -7, 0.2],
    [0.45, 'tail', 4, 0.12],
    [0.6, 'tail', 0, 0.4],
    ...chuckle(0.3, 4),
  ],
  { pause: 0.3 },
);

export const JOY_MOVES = { jumpOut, cheer, giggle, hopWithJoy };
