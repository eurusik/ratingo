import type { Params } from '@/shared/ui/mascot/engine/move';
import { STAGE_REST, type SharedKey } from '@/shared/ui/mascot/engine/pose';
import { FLEX } from '../flex';

export type CalmKey =
  | SharedKey
  | 'breath'
  | 'look'
  | 'mouth'
  | 'toss'
  | 'eaten'
  | 'arm'
  | 'armLength'
  | 'dig'
  | 'stir'
  | 'rock'
  | 'pull'
  | 'head'
  | 'tail';

export const REST: Params<CalmKey> = {
  ...STAGE_REST,
  blink: 0,
  breath: 0,
  look: 0,
  earL: 0,
  earR: 0,
  mouth: 0,
  toss: 0,
  eaten: 0,
  arm: 0,
  armLength: 0,
  dig: 0,
  stir: 0,
  rock: 0,
  pull: 0,
  head: 0,
  tail: 0,
};

export const POSE_FLEX = {
  breath: FLEX.breath,
  earL: FLEX.ear,
  earR: FLEX.ear,
  mouth: FLEX.mouth,
  arm: FLEX.arm,
  dig: FLEX.dig,
  stir: FLEX.stir,
  rock: FLEX.rock,
  pull: FLEX.pull,
  head: FLEX.head,
  tail: FLEX.tail,
};

export type CalmParams = Params<keyof typeof POSE_FLEX>;
