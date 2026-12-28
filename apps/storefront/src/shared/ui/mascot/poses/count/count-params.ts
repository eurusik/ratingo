import type { Params } from '@/shared/ui/mascot/engine/move';
import { STAGE_REST, type SharedKey } from '@/shared/ui/mascot/engine/pose';
import { FLEX } from '../flex';

export type CountKey =
  | SharedKey
  | 'breath'
  | 'head'
  | 'reachX'
  | 'reachY'
  | 'palm'
  | 'wrist'
  | 'first'
  | 'second'
  | 'third'
  | 'tail'
  | 'look'
  | 'lookY'
  | 'meet';

export const REST: Params<CountKey> = {
  ...STAGE_REST,
  blink: 0,
  earL: 0,
  earR: 0,
  breath: 0,
  head: 0,
  reachX: 0,
  reachY: 0,
  palm: 0,
  wrist: 0,
  first: 0,
  second: 0,
  third: 0,
  tail: 0,
  look: 0,
  lookY: 0,
  meet: 0,
};

export const POSE_FLEX = {
  earL: FLEX.ear,
  earR: FLEX.ear,
  breath: FLEX.breath,
  head: FLEX.head,
  reachX: FLEX.nod,
  reachY: FLEX.nod,
  palm: FLEX.arm,
  wrist: FLEX.arm,
  first: FLEX.lean,
  second: FLEX.lean,
  third: FLEX.lean,
};

export type CountParams = Params<keyof typeof POSE_FLEX>;
