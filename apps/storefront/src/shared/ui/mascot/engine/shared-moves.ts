import { createMove, type Move } from './move';
import type { SharedKey } from './pose';

export function blinkOnce<Key extends string>(): Move<Key | SharedKey> {
  return createMove<Key | SharedKey>(
    [
      [0, 'blink', 1, 0.16],
      [0.26, 'blink', 0, 0.24],
    ],
    { isBackground: true },
  );
}

type Ear = 'earL' | 'earR';

export function twitchEar<Key extends string>(ear: Ear): Move<Key | SharedKey> {
  const angle = ear === 'earL' ? -9 : 9;
  return createMove<Key | SharedKey>(
    [
      [0, ear, angle, 0.07],
      [0.07, ear, -angle * 0.3, 0.09],
      [0.16, ear, angle * 0.7, 0.08],
      [0.24, ear, 0, 0.22, 'out'],
    ],
    { isBackground: true },
  );
}
