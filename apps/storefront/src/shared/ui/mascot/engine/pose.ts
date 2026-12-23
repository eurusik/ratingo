import { Contour, createFlexProbes, type Flex, type Skin } from './contour';
import type { Move, Params } from './move';
import type { PatienceLimit } from './patience';

export type MascotOpening = 'entrance' | 'greeting';

export type StageKey = 'y' | 'squash' | 'front' | 'show';
export type SharedKey = StageKey | 'blink' | 'earL' | 'earR';

export interface Layer<Key extends string> {
  draw: (params: Params<Key>) => void;
}

type Range = readonly [min: number, max: number];

export interface Habits<Key extends string> {
  blinkEvery?: Range;
  gagEvery: Range;
  gags: readonly Move<Key>[];
}

interface TouchReaction<Key extends string> {
  move: Move<Key>;
  annoyed?: PatienceLimit & { move: Move<Key> };
}

interface Trail<Key extends string> {
  follower: Key;
  leader: Key;
  strength: number;
}

export interface Pose<Key extends string> {
  rest: Params<Key>;
  flex: Partial<Flex<Key>>;
  sway: (params: Params<Key>, seconds: number, strength: number) => void;
  trail?: Trail<Key>;
  assemble: (art: Element) => Layer<Key>[];
  openings: Partial<Record<MascotOpening, Move<Key>>>;
  touch: TouchReaction<Key>;
  habits: Habits<Key>;
}

export const STAGE_REST: Params<StageKey> = { y: 0, squash: 0, front: 1, show: 1 };

interface Flexibility<FlexKey extends string> {
  rest: Params<NoInfer<FlexKey>>;
  flex: Flex<FlexKey>;
}

export function createContours<FlexKey extends string, Weights>(
  paths: readonly Element[],
  { rest, flex }: Flexibility<FlexKey>,
  skin: Skin<NoInfer<FlexKey>, Weights>,
  segmentLength?: number,
): Contour<FlexKey, Weights>[] {
  const flexProbes = createFlexProbes(flex, rest);
  return paths.map((path) => new Contour(path, skin, flexProbes, segmentLength));
}
