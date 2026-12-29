import type { Params } from '@/shared/ui/mascot/engine/move';
import { STAGE_REST, type SharedKey } from '@/shared/ui/mascot/engine/pose';
import { FLEX } from '../flex';

export type WriteKey =
  | SharedKey
  | 'breath'
  | 'head'
  | 'hand'
  | 'penX'
  | 'penY'
  | 'jot'
  | 'foot'
  | 'tail'
  | 'tongue'
  | 'lick'
  | 'look'
  | 'lookY'
  | 'meet';

export const REST: Params<WriteKey> = {
  ...STAGE_REST,
  blink: 0,
  earL: 0,
  earR: 0,
  breath: 0,
  head: 0,
  hand: 0,
  penX: 0,
  penY: 0,
  jot: 0,
  foot: 0,
  tail: 0,
  tongue: 1,
  lick: 0,
  look: 0,
  lookY: 0,
  meet: 0,
};

export const POSE_FLEX = {
  earL: FLEX.ear,
  earR: FLEX.ear,
  breath: FLEX.breath,
  head: FLEX.head,
  hand: FLEX.arm,
  penX: FLEX.nod,
  penY: FLEX.nod,
  foot: FLEX.arm,
};

export type WriteParams = Params<keyof typeof POSE_FLEX>;
