import type { Params } from '@/shared/ui/mascot/engine/move';
import { STAGE_REST, type SharedKey } from '@/shared/ui/mascot/engine/pose';
import { FLEX } from '../flex';

export type PlaneKey =
  | SharedKey
  | 'breath'
  | 'head'
  | 'throwArm'
  | 'restArm'
  | 'wave'
  | 'waveTilt'
  | 'flight'
  | 'released'
  | 'flap'
  | 'grab'
  | 'tail'
  | 'watch'
  | 'look'
  | 'lookY'
  | 'meet';

export const THROW_ARM = {
  swungBack: 0,
  aiming: 1,
  thrown: 2,
  lowered: 3,
  resting: 4,
  reaching: 5,
  pulling: 6,
  reading: 7,
};

export const REST_ARM = { leaning: 0, grasping: 1, carrying: 2, holding: 3 };

export const REST: Params<PlaneKey> = {
  ...STAGE_REST,
  blink: 0,
  earL: 0,
  earR: 0,
  breath: 0,
  head: 0,
  throwArm: THROW_ARM.aiming,
  restArm: REST_ARM.leaning,
  wave: 0,
  waveTilt: 0,
  flight: 0,
  released: 0,
  flap: 0,
  grab: 0,
  tail: 0,
  watch: 0,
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

export type PlaneParams = Params<keyof typeof POSE_FLEX>;
