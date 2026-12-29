import type { Params } from '@/shared/ui/mascot/engine/move';
import { STAGE_REST, type SharedKey } from '@/shared/ui/mascot/engine/pose';
import { FLEX } from '../flex';

export type HurryKey =
  | SharedKey
  | 'walk'
  | 'bob'
  | 'head'
  | 'carry'
  | 'stack'
  | 'toss'
  | 'tail'
  | 'look'
  | 'lookY'
  | 'meet';

export const REST: Params<HurryKey> = {
  ...STAGE_REST,
  blink: 0,
  earL: 0,
  earR: 0,
  walk: 0,
  bob: 0,
  head: 0,
  carry: 0,
  stack: 0,
  toss: 0,
  tail: 0,
  look: 0,
  lookY: 0,
  meet: 0,
};

export const POSE_FLEX = {
  earL: FLEX.ear,
  earR: FLEX.ear,
  head: FLEX.head,
  carry: FLEX.rock,
};

export type HurryParams = Params<keyof typeof POSE_FLEX>;
