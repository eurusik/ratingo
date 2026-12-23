import type { Params } from '@/shared/ui/mascot/engine/move';
import { STAGE_REST, type SharedKey } from '@/shared/ui/mascot/engine/pose';
import { FLEX } from '../flex';

export type CuriousKey =
  | SharedKey
  | 'breath'
  | 'look'
  | 'lookY'
  | 'meet'
  | 'lid'
  | 'doubt'
  | 'head'
  | 'lean'
  | 'nod'
  | 'tail';

export const REST: Params<CuriousKey> = {
  ...STAGE_REST,
  blink: 0,
  breath: 0,
  look: 0,
  lookY: 0,
  meet: 0,
  lid: 0.5,
  doubt: 0.16,
  earL: 0,
  earR: 0,
  head: 0,
  lean: 0,
  nod: 0,
  tail: 0,
};

export const POSE_FLEX = {
  breath: FLEX.breath,
  earL: FLEX.ear,
  earR: FLEX.ear,
  head: FLEX.head,
  lean: FLEX.lean,
  nod: FLEX.nod,
  tail: FLEX.tail,
};

export type CuriousParams = Params<keyof typeof POSE_FLEX>;
