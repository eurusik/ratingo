import type { Params } from '@/shared/ui/mascot/engine/move';
import { STAGE_REST, type SharedKey } from '@/shared/ui/mascot/engine/pose';
import { FLEX } from '../flex';

export type StarKey =
  | SharedKey
  | 'breath'
  | 'rise'
  | 'head'
  | 'arm'
  | 'wrist'
  | 'paw'
  | 'tail'
  | 'look'
  | 'lookY'
  | 'meet';

export const REST: Params<StarKey> = {
  ...STAGE_REST,
  blink: 0,
  earL: 0,
  earR: 0,
  breath: 0,
  rise: 0,
  head: 0,
  arm: 0,
  wrist: 0,
  paw: 0,
  tail: 0,
  look: 0,
  lookY: 0,
  meet: 0,
};

export const POSE_FLEX = {
  earL: FLEX.ear,
  earR: FLEX.ear,
  breath: FLEX.breath,
  rise: FLEX.nod,
  head: FLEX.head,
  arm: FLEX.arm,
  wrist: FLEX.arm,
  paw: FLEX.arm,
};

export type StarParams = Params<keyof typeof POSE_FLEX>;
