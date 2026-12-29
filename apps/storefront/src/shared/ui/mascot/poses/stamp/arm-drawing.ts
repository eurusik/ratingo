import { lerp, type Vertex } from '@/shared/ui/mascot/engine/geometry';
import { mixLine } from '../plane/drawn-line';

export type Line = readonly Vertex[];

export interface HandDrawing {
  turn: number;
  hand: Line;
  cuff: Line;
  fingers: readonly Line[];
  tips: Vertex;
}

export interface ArmDrawing extends HandDrawing {
  outer: Line;
  inner: Line;
  shade: Line;
  shaded: Vertex;
}

export interface LeftArmDrawing extends ArmDrawing {
  armpit: Line;
  hip: Line;
  pit: Line;
  gusseted: number;
}

export interface RightArmDrawing extends ArmDrawing {
  ink: Vertex;
  armhole: number;
  raised: number;
  folded: number;
  shoulder: Line;
  tuft: Line;
  wedge: Line;
  fold: Line;
  chest: Line;
  side: Line;
  spur: Line;
}

export type Placed<Drawing> = readonly [at: number, drawing: Drawing];

type Mixable = number | Line | readonly Line[];

const isLines = (value: Line | readonly Line[]): value is readonly Line[] =>
  Array.isArray(value[0][0]);

function mixValue(from: Mixable, to: Mixable, t: number): Mixable {
  if (typeof from === 'number') return lerp(from, to as number, t);
  if (typeof from[0] === 'number')
    return (from as unknown as number[]).map((value, index) =>
      lerp(value, (to as unknown as number[])[index], t),
    ) as unknown as Line;
  if (isLines(from))
    return from.map((line, index) => mixLine(line, (to as readonly Line[])[index], t));
  return mixLine(from, to as Line, t);
}

export function mixDrawing<Drawing extends object>(from: Drawing, to: Drawing, t: number): Drawing {
  if (t <= 0) return from;
  if (t >= 1) return to;
  const keys = Object.keys(from) as (keyof Drawing)[];
  return Object.fromEntries(
    keys.map((key) => [key, mixValue(from[key] as Mixable, to[key] as Mixable, t)]),
  ) as Drawing;
}

export function drawingAt<Drawing extends object>(
  drawings: readonly Placed<Drawing>[],
  at: number,
): Drawing {
  const next = drawings.findIndex(([place]) => place >= at);
  if (next < 0) return drawings[drawings.length - 1][1];
  if (next === 0) return drawings[0][1];
  const [from, start] = drawings[next - 1];
  const [to, end] = drawings[next];
  return mixDrawing(start, end, (at - from) / (to - from));
}
