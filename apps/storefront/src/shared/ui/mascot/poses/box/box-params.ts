import type { Params } from '@/shared/ui/mascot/engine/move';
import { STAGE_REST, type SharedKey } from '@/shared/ui/mascot/engine/pose';
import { FLEX } from '../flex';

export type BoxKey =
  | SharedKey
  | 'breath'
  | 'head'
  | 'reach'
  | 'handX'
  | 'handY'
  | 'drop'
  | 'paper'
  | 'tail'
  | 'look'
  | 'lookY'
  | 'meet';

export const REST: Params<BoxKey> = {
  ...STAGE_REST,
  blink: 0,
  earL: 0,
  earR: 0,
  breath: 0,
  head: 0,
  reach: 0,
  handX: 0,
  handY: 0,
  drop: 0,
  paper: 0,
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
  reach: FLEX.arm,
  handX: FLEX.nod,
  handY: FLEX.nod,
};

export type BoxParams = Params<keyof typeof POSE_FLEX>;
