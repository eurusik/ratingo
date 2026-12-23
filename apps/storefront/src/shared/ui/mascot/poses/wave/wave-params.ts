import type { Params } from '@/shared/ui/mascot/engine/move';
import { STAGE_REST, type SharedKey } from '@/shared/ui/mascot/engine/pose';
import { FLEX } from '../flex';

export type WaveKey =
  | SharedKey
  | 'breath'
  | 'look'
  | 'lookY'
  | 'meet'
  | 'lid'
  | 'doubt'
  | 'wink'
  | 'head'
  | 'arm'
  | 'wrist'
  | 'tail';

export const REST: Params<WaveKey> = {
  ...STAGE_REST,
  blink: 0,
  breath: 0,
  look: 0,
  lookY: 0,
  meet: 0,
  lid: 0.22,
  doubt: 0,
  wink: 0,
  earL: 0,
  earR: 0,
  head: 0,
  arm: 0,
  wrist: 0,
  tail: 0,
};

export const POSE_FLEX = {
  breath: FLEX.breath,
  earL: FLEX.ear,
  earR: FLEX.ear,
  head: FLEX.head,
  arm: FLEX.arm,
  wrist: FLEX.paw,
  tail: FLEX.tail,
};

export type WaveParams = Params<keyof typeof POSE_FLEX>;
