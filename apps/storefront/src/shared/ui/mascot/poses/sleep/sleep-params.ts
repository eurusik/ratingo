import type { Params } from '@/shared/ui/mascot/engine/move';
import { STAGE_REST, type SharedKey } from '@/shared/ui/mascot/engine/pose';
import { FLEX } from '../flex';

export const GRAIN_INDEXES = [0, 1, 2] as const;

export type GrainIndex = (typeof GRAIN_INDEXES)[number];

export type SleepKey =
  | SharedKey
  | 'breath'
  | 'headBreath'
  | 'look'
  | 'mouth'
  | 'head'
  | `spill${GrainIndex}`
  | `hop${GrainIndex}`;

export const REST: Params<SleepKey> = {
  ...STAGE_REST,
  blink: 1,
  breath: 0,
  headBreath: 0,
  look: 0,
  earL: 0,
  earR: 0,
  mouth: 0,
  head: 0,
  spill0: 0,
  spill1: 0,
  spill2: 0,
  hop0: 0,
  hop1: 0,
  hop2: 0,
};

export const POSE_FLEX = {
  breath: FLEX.breath,
  headBreath: FLEX.headBreath,
  earL: FLEX.ear,
  earR: FLEX.ear,
  mouth: FLEX.mouth,
  head: FLEX.head,
};

export type SleepParams = Params<keyof typeof POSE_FLEX>;
