import { mixVertex, type Vertex } from '@/shared/ui/mascot/engine/geometry';
import type { HandDrawing, Placed } from './arm-drawing';
import { fromWrist, toWrist, wristOf, type Wrist } from './held-hand';
import * as leftArm from './left-arm-drawings';
import * as rightArm from './right-arm-drawings';
import {
  BREATHED,
  CLASPED,
  HELD,
  INSPECTED,
  PATTED,
  POLISHED,
  type StampPlace,
} from './solid-stamp';
import { aboutView, combined, mixTurn } from './solid-turn';
import { ACT } from './stamp-params';

export interface Wrists {
  left: Wrist;
  right: Wrist;
}

interface Grip {
  knob: Vertex;
  turn: StampPlace['turn'];
}

const gripOf = ({ knob, turn }: StampPlace, hand: HandDrawing): Grip => {
  const wrist = wristOf(hand);
  return { knob: toWrist(wrist)(knob), turn: combined(aboutView(-wrist.turn), turn) };
};

const placeOf = ({ knob, turn }: Grip, wrist: Wrist): StampPlace => ({
  knob: fromWrist(wrist)(knob),
  turn: combined(aboutView(wrist.turn), turn),
});

const mixGrip = (from: Grip, to: Grip, t: number): Grip => ({
  knob: mixVertex(from.knob, to.knob, t),
  turn: mixTurn(from.turn, to.turn, t),
});

const LEFT_HELD = gripOf(HELD, leftArm.LEFT_HOLDING);
const LEFT_CLASPED = gripOf(CLASPED, leftArm.LEFT_CLASPING);
const LEFT_POLISHED = gripOf(POLISHED, leftArm.LEFT_POLISHING);
const LEFT_PATTED = gripOf(PATTED, leftArm.LEFT_PATTING);

const RIGHT_CLASPED = gripOf(CLASPED, rightArm.RIGHT_CLASPING);
const RIGHT_BREATHED = gripOf(BREATHED, rightArm.RIGHT_BREATHING);
const RIGHT_INSPECTED: Grip = {
  knob: RIGHT_CLASPED.knob,
  turn: gripOf(INSPECTED, rightArm.RIGHT_LIFTING).turn,
};

const LEFT_GRIPS: readonly Placed<Grip>[] = [
  [ACT.holding, LEFT_HELD],
  [ACT.clasped, LEFT_CLASPED],
  [5.05, LEFT_CLASPED],
  [5.7, LEFT_POLISHED],
  [6.15, LEFT_POLISHED],
  [7.15, LEFT_HELD],
  [ACT.done, LEFT_HELD],
];

const RIGHT_GRIPS: readonly Placed<Grip>[] = [
  [ACT.clasped, RIGHT_CLASPED],
  [1.55, RIGHT_CLASPED],
  [ACT.inspecting, RIGHT_INSPECTED],
  [3.6, RIGHT_BREATHED],
  [3.95, RIGHT_BREATHED],
  [4.6, RIGHT_CLASPED],
  [ACT.lowered, RIGHT_CLASPED],
];

function gripAt(grips: readonly Placed<Grip>[], at: number): Grip {
  const next = Math.max(
    1,
    grips.findIndex(([place]) => place >= at),
  );
  const [[from, start], [to, end]] = [grips[next - 1], grips[next]];
  return mixGrip(start, end, (at - from) / (to - from));
}

export function stampIn({ left, right }: Wrists, act: number, smack: number): StampPlace {
  const isInRight = act > ACT.clasped && act < ACT.lowered;
  if (isInRight) return placeOf(gripAt(RIGHT_GRIPS, act), right);
  return placeOf(mixGrip(gripAt(LEFT_GRIPS, act), LEFT_PATTED, smack), left);
}
