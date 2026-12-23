import type { Params } from '@/shared/ui/mascot/engine/move';
import { STAGE_REST, type SharedKey } from '@/shared/ui/mascot/engine/pose';
import { FLEX } from '../flex';

export type JoyKey = SharedKey | 'breath' | 'head' | 'armL' | 'armR' | 'wrists' | 'laugh' | 'tail';

export const REST: Params<JoyKey> = {
  ...STAGE_REST,
  blink: 0,
  breath: 0,
  earL: 0,
  earR: 0,
  head: 0,
  armL: 0,
  armR: 0,
  wrists: 0,
  laugh: 0,
  tail: 0,
};

export const POSE_FLEX = {
  breath: FLEX.breath,
  earL: FLEX.ear,
  earR: FLEX.ear,
  head: FLEX.head,
  armL: FLEX.arm,
  armR: FLEX.arm,
  wrists: FLEX.paw,
  laugh: FLEX.mouth,
};

export type JoyParams = Params<keyof typeof POSE_FLEX>;
