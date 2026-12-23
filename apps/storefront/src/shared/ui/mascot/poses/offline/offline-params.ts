import type { Params } from '@/shared/ui/mascot/engine/move';
import { STAGE_REST, type SharedKey } from '@/shared/ui/mascot/engine/pose';
import { FLEX } from '../flex';

export type OfflineKey =
  | SharedKey
  | 'breath'
  | 'look'
  | 'lookY'
  | 'meet'
  | 'lid'
  | 'doubt'
  | 'head'
  | 'scratch'
  | 'plug'
  | 'tail';

export const REST: Params<OfflineKey> = {
  ...STAGE_REST,
  blink: 0,
  breath: 0,
  look: 0,
  lookY: 0,
  meet: 0,
  lid: 0.38,
  doubt: -0.14,
  earL: 0,
  earR: 0,
  head: 0,
  scratch: 0,
  plug: 0,
  tail: 0,
};

export const POSE_FLEX = {
  breath: FLEX.breath,
  earL: FLEX.ear,
  earR: FLEX.ear,
  head: FLEX.head,
  scratch: FLEX.breath,
  plug: FLEX.arm,
  tail: FLEX.tail,
};

export type OfflineParams = Params<keyof typeof POSE_FLEX>;
