export type Params<Key extends string> = Record<Key, number>;

const EASINGS = {
  line: (t: number) => t,
  soft: (t: number) => t * t * t * (t * (6 * t - 15) + 10),
  inOut: (t: number) => t * t * (3 - 2 * t),
  out: (t: number) => 1 - (1 - t) ** 3,
  in: (t: number) => t * t,
  back: (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2,
};

export type EasingName = keyof typeof EASINGS;

export function ease(name: EasingName, t: number): number {
  return EASINGS[name](t);
}

export type Step<Key extends string> = readonly [
  at: number,
  key: Key,
  to: number,
  duration: number,
  easing?: EasingName,
];

export interface Tween<Key extends string> {
  at: number;
  key: Key;
  to: number;
  duration: number;
  easing: EasingName;
}

export interface Move<Key extends string> {
  tweens: readonly Tween<Key>[];
  startsFrom?: Partial<Params<Key>>;
  length: number;
  busyFor: number;
}

interface MoveOptions<Key extends string> {
  startsFrom?: Partial<Params<Key>>;
  pause?: number;
  isBackground?: boolean;
}

const GAZE_KEYS = new Set(['look', 'lookY', 'meet']);
const LID_KEY = 'blink';
const NEARLY_SHUT = 0.9;
const INSTANT_SECONDS = 0.02;
const GLANCE_SECONDS = 0.36;
const LID_OPENING_SECONDS = 0.32;

function gentleDuration<Key extends string>([, key, to, duration]: Step<Key>): number | undefined {
  if (GAZE_KEYS.has(key) && duration > INSTANT_SECONDS) return Math.max(duration, GLANCE_SECONDS);
  if (key === LID_KEY && to < NEARLY_SHUT) return Math.max(duration, LID_OPENING_SECONDS);
  return undefined;
}

function secondsUntilNext<Key extends string>(step: Step<Key>, steps: readonly Step<Key>[]) {
  const [at, key] = step;
  const laterStarts = steps
    .filter(([otherAt, otherKey]) => otherKey === key && otherAt > at)
    .map(([otherAt]) => otherAt - at);
  return Math.min(...laterStarts);
}

function toTween<Key extends string>(step: Step<Key>, steps: readonly Step<Key>[]): Tween<Key> {
  const [at, key, to, duration, easing = 'inOut'] = step;
  const gentle = gentleDuration(step);
  if (gentle === undefined) return { at, key, to, duration, easing };
  return {
    at,
    key,
    to,
    duration: Math.min(gentle, secondsUntilNext(step, steps)),
    easing: 'soft',
  };
}

export function createMove<Key extends string>(
  steps: readonly Step<Key>[],
  { startsFrom, pause = 0, isBackground = false }: MoveOptions<Key> = {},
): Move<Key> {
  const tweens = steps.map((step) => toTween(step, steps));
  const length = Math.max(...tweens.map(({ at, duration }) => at + duration));
  return { tweens, startsFrom, length, busyFor: isBackground ? 0 : length + pause };
}

export function inTurn<Key extends string>(
  parts: readonly (readonly [startsAt: number, move: Move<Key>])[],
  pause = 0.5,
): Move<Key> {
  const tweens = parts.flatMap(([startsAt, move]) =>
    move.tweens.map((tween) => ({ ...tween, at: tween.at + startsAt })),
  );
  const length = Math.max(...tweens.map(({ at, duration }) => at + duration));
  return { tweens, startsFrom: parts[0]?.[1].startsFrom, length, busyFor: length + pause };
}

export function shutterSteps<Key extends string>(
  key: Key,
  startsAt: number,
  count: number,
  { every, open, openFor, shutFor }: Record<'every' | 'open' | 'openFor' | 'shutFor', number>,
): Step<Key>[] {
  return Array.from({ length: count }, (_, index) => startsAt + index * every).flatMap(
    (at): Step<Key>[] => [
      [at, key, open, openFor],
      [at + openFor + 0.01, key, 0, shutFor],
    ],
  );
}
