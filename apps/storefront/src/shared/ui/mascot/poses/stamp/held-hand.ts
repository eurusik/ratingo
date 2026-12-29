import { lerp, mixVertex, ramp, type Vertex } from '@/shared/ui/mascot/engine/geometry';
import { findPart, findParts, writeAttribute } from '@/shared/ui/mascot/engine/svg-part';
import { ribbon, smoothRun } from '../plane/drawn-line';
import type { ArmDrawing, HandDrawing, Line } from './arm-drawing';

export interface Wrist {
  at: Vertex;
  turn: number;
}

const HELD_FROM = 0.55;

const middle = (line: Line): Vertex => mixVertex(line[0], line[line.length - 1], 0.5);

const turned = ([x, y]: Vertex, degrees: number): Vertex => {
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [x * cos - y * sin, x * sin + y * cos];
};

export const wristOf = ({ hand, turn }: HandDrawing): Wrist => ({ at: middle(hand), turn });

export const toWrist =
  ({ at, turn }: Wrist) =>
  ([x, y]: Vertex): Vertex =>
    turned([x - at[0], y - at[1]], -turn);

export const fromWrist =
  ({ at, turn }: Wrist) =>
  (point: Vertex): Vertex => {
    const [x, y] = turned(point, turn);
    return [x + at[0], y + at[1]];
  };

export type ReleasedArm<Drawing extends ArmDrawing> = Drawing & {
  wrist: Line;
  offset: Line;
  heldOuter: Line;
  heldInner: Line;
};

export function release<Drawing extends ArmDrawing>(drawing: Drawing): ReleasedArm<Drawing> {
  const wrist = wristOf(drawing);
  const local = toWrist(wrist);
  return {
    ...drawing,
    wrist: [wrist.at],
    offset: [[0, 0]],
    hand: drawing.hand.map(local),
    cuff: drawing.cuff.map(local),
    fingers: drawing.fingers.map((finger) => finger.map(local)),
    heldOuter: drawing.outer.map(local),
    heldInner: drawing.inner.map(local),
  };
}

export type Hold = (share: number) => number;

export interface ArmHold {
  outer: Hold;
  inner: Hold;
}

export const heldAtEnd: Hold = (share) => ramp(HELD_FROM, 1, share);

export const heldAtStart: Hold = (share) => 1 - ramp(0, 1 - HELD_FROM, share);

export function grip<Drawing extends ArmDrawing>(
  drawing: ReleasedArm<Drawing>,
  hold: ArmHold,
  move: (wrist: Wrist) => Wrist,
): Drawing & { held: Wrist; place: (point: Vertex) => Vertex } {
  const [[x, y]] = drawing.wrist;
  const [[dx, dy]] = drawing.offset;
  const held = move({ at: [x + dx, y + dy], turn: drawing.turn });
  const place = fromWrist(held);
  const follow = (free: Line, held: Line, holdAt: Hold) =>
    free.map((point, index) =>
      mixVertex(point, place(held[index]), holdAt(index / (free.length - 1))),
    );
  return {
    ...drawing,
    held,
    place,
    hand: drawing.hand.map(place),
    cuff: drawing.cuff.map(place),
    fingers: drawing.fingers.map((finger) => finger.map(place)),
    outer: follow(drawing.outer, drawing.heldOuter, hold.outer),
    inner: follow(drawing.inner, drawing.heldInner, hold.inner),
  };
}

export const away = <Drawing extends ArmDrawing>(
  drawing: ReleasedArm<Drawing>,
  offset: Vertex,
): ReleasedArm<Drawing> => ({ ...drawing, offset: [offset] });

const fromStart = (line: Line, from: Vertex, to: Vertex): Line =>
  line.map(([x, y], index) => {
    const pull = 1 - ramp(0, 0.35, index / (line.length - 1));
    return [x + (to[0] - from[0]) * pull, y + (to[1] - from[1]) * pull];
  });

export function withHand<Drawing extends ArmDrawing>(
  arm: ReleasedArm<Drawing>,
  { turn, hand, cuff, fingers, tips }: ReleasedArm<Drawing>,
): ReleasedArm<Drawing> {
  const last = hand.length - 1;
  return {
    ...arm,
    turn,
    hand,
    cuff,
    fingers,
    tips,
    heldOuter: fromStart(arm.heldOuter, arm.heldOuter[0], hand[0]),
    heldInner: fromStart(arm.heldInner, arm.heldInner[0], hand[last]),
  };
}

const TIP = 6;

const fingerWidth = (share: number) => lerp(0.96, 0.3, share);

export const rounded = (line: Line, widthAt: (share: number) => number = () => 1) =>
  ribbon(line, widthAt) + ribbon([line[1], line[0]], () => widthAt(0));

export class HeldHand {
  private readonly palms: Element[];
  private readonly outline: Element;
  private readonly heel: Element;
  private readonly fingers: Element[];
  private isBehind = false;

  constructor(
    private readonly hand: Element,
    ghosts: readonly Element[],
    private readonly held: Element,
    private readonly roundness: number,
  ) {
    this.palms = [...findParts(hand, 'palm'), ...ghosts];
    this.outline = findPart(hand, 'outline');
    this.heel = findPart(hand, 'heel');
    this.fingers = findParts(hand, 'finger');
  }

  putBehind(isBehind: boolean): void {
    if (isBehind === this.isBehind) return;
    this.isBehind = isBehind;
    this.hand.parentNode?.insertBefore(this.hand, isBehind ? this.held : null);
  }

  draw({ hand, fingers, cuff, tips: [start, end] }: HandDrawing): void {
    const last = cuff.length - 1;
    const heel = cuff.map((point, index) =>
      mixVertex(mixVertex(cuff[0], cuff[last], index / last), point, this.roundness),
    );
    const palm = `M${smoothRun(hand)}ZM${smoothRun(heel)}Z`;
    for (const element of this.palms) writeAttribute(element, 'd', palm);
    writeAttribute(this.heel, 'd', `M${smoothRun(heel)}`);
    writeAttribute(this.outline, 'd', `M${smoothRun(hand.slice(TIP, -TIP))}`);
    const lines = [
      ribbon(hand.slice(0, TIP + 1).reverse(), (share) => lerp(1, start, share)),
      ribbon(hand.slice(-TIP - 1), (share) => lerp(1, end, share)),
      ...fingers.map((finger) => rounded(finger, fingerWidth)),
    ];
    this.fingers.forEach((finger, index) => writeAttribute(finger, 'd', lines[index]));
  }
}
