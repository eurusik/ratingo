import type { Params } from '@/shared/ui/mascot/engine/move';
import { STAGE_REST, type SharedKey } from '@/shared/ui/mascot/engine/pose';
import { FLEX } from '../flex';

export type DreamKey =
  SharedKey | 'breath' | 'head' | 'lean' | 'hug' | 'tilt' | 'tail' | 'look' | 'lookY' | 'meet';

export const REST: Params<DreamKey> = {
  ...STAGE_REST,
  blink: 0,
  earL: 0,
  earR: 0,
  breath: 0,
  head: 0,
  lean: 0,
  hug: 0,
  tilt: 0,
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
  lean: FLEX.lean,
  hug: FLEX.nod,
  tilt: FLEX.arm,
};

export type DreamParams = Params<keyof typeof POSE_FLEX>;
