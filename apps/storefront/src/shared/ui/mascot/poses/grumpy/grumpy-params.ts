import type { Params } from '@/shared/ui/mascot/engine/move';
import { STAGE_REST, type SharedKey } from '@/shared/ui/mascot/engine/pose';
import { FLEX } from '../flex';

export type GrumpyKey =
  SharedKey | 'breath' | 'look' | 'meet' | 'frown' | 'arm' | 'paw' | 'mutter' | 'head' | 'tail';

export const REST: Params<GrumpyKey | 'fur'> = {
  ...STAGE_REST,
  blink: 0,
  breath: 0,
  look: 0,
  meet: 0,
  frown: 0,
  arm: 0,
  paw: 0,
  fur: 0,
  mutter: 0,
  earL: 0,
  earR: 0,
  head: 0,
  tail: 0,
};

export const POSE_FLEX = {
  breath: FLEX.breath,
  frown: FLEX.frown,
  arm: FLEX.arm,
  paw: FLEX.paw,
  fur: FLEX.fur,
  earL: FLEX.ear,
  earR: FLEX.ear,
  head: FLEX.head,
};

export type GrumpyParams = Params<keyof typeof POSE_FLEX>;
