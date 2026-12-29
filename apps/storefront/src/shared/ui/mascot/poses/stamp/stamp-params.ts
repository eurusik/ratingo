import type { Params } from '@/shared/ui/mascot/engine/move';
import { STAGE_REST, type SharedKey } from '@/shared/ui/mascot/engine/pose';
import { FLEX } from '../flex';

export type StampKey =
  | SharedKey
  | 'breath'
  | 'head'
  | 'tail'
  | 'act'
  | 'smack'
  | 'press'
  | 'wipe'
  | 'smile'
  | 'blow'
  | 'squint'
  | 'look'
  | 'lookY'
  | 'meet';

export const ACT = {
  holding: 0,
  clasped: 1.3,
  inspecting: 2.9,
  breathing: 3.75,
  lowered: 4.85,
  polishing: 5.95,
  done: 7.35,
};

export const REST: Params<StampKey> = {
  ...STAGE_REST,
  blink: 0,
  earL: 0,
  earR: 0,
  breath: 0,
  head: 0,
  tail: 0,
  act: ACT.holding,
  smack: 0,
  press: 0,
  wipe: 0,
  smile: 0,
  blow: 0,
  squint: 0,
  look: 0,
  lookY: 0,
  meet: 0,
};

export const POSE_FLEX = {
  earL: FLEX.ear,
  earR: FLEX.ear,
  breath: FLEX.breath,
  head: FLEX.head,
};

export type StampParams = Params<keyof typeof POSE_FLEX>;
