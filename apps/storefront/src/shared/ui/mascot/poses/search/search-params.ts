import type { Params } from '@/shared/ui/mascot/engine/move';
import { STAGE_REST, type SharedKey } from '@/shared/ui/mascot/engine/pose';
import { FLEX } from '../flex';

export type SearchKey =
  | SharedKey
  | 'breath'
  | 'head'
  | 'torch'
  | 'finger'
  | 'foot'
  | 'tail'
  | 'sweep'
  | 'look'
  | 'lookY'
  | 'meet';

export const REST: Params<SearchKey> = {
  ...STAGE_REST,
  blink: 0,
  breath: 0,
  earL: 0,
  earR: 0,
  head: 0,
  torch: 0,
  finger: 0,
  foot: 0,
  tail: 0,
  sweep: 1,
  look: 0,
  lookY: 0,
  meet: 0,
};

export const POSE_FLEX = {
  breath: FLEX.breath,
  earL: FLEX.ear,
  earR: FLEX.ear,
  head: FLEX.head,
  torch: FLEX.arm,
  finger: FLEX.arm,
  foot: FLEX.arm,
};

export type SearchParams = Params<keyof typeof POSE_FLEX>;
