import type { Point, Vertex } from './geometry';
import type { Params } from './move';

export interface Skin<Key extends string, Weights> {
  weigh: (x: number, y: number) => Weights;
  bend: (params: Params<Key>, weights: Weights, point: Point) => void;
}

export interface FlexRange {
  grain: number;
  reach: readonly number[];
}

export type Flex<Key extends string> = Record<Key, FlexRange>;

export interface FlexProbes<Key extends string> {
  keys: readonly Key[];
  rest: Params<Key>;
  probes: readonly { bit: number; params: Params<Key> }[];
}

export function createFlexProbes<Key extends string>(
  flex: Flex<Key>,
  rest: Params<Key>,
): FlexProbes<Key> {
  const keys = Object.keys(flex) as Key[];
  const probes = keys.flatMap((key, index) =>
    flex[key].reach.map((offset) => ({
      bit: 1 << index,
      params: { ...rest, [key]: rest[key] + offset },
    })),
  );
  return { keys, rest, probes };
}

interface Segment<Weights> {
  command: string;
  points: { x: number; y: number; weights: Weights }[];
  movers: number;
}

const PATH_TOKENS = /[MLCZ]|-?\d*\.?\d+/g;
const PATH_COMMAND = /[MLCZ]/;
const CLOSED_GAP = 1;
const VISIBLE_SHIFT = 0.04;
const HALF_UNIT_STEPS = 2;

export const DEFAULT_SEGMENT_LENGTH = 45;

type Command = readonly [name: string, ...points: Vertex[]];

function midpoint([ax, ay]: Vertex, [bx, by]: Vertex, t: number): Vertex {
  return [ax + (bx - ax) * t, ay + (by - ay) * t];
}

function splitCount([ax, ay]: Vertex, [bx, by]: Vertex, segmentLength: number): number {
  return Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / segmentLength));
}

function splitLine(from: Vertex, to: Vertex, segmentLength: number): Command[] {
  const count = splitCount(from, to, segmentLength);
  return Array.from({ length: count }, (_, index) => [
    'L',
    midpoint(from, to, (index + 1) / count),
  ]);
}

function splitCurve(from: Vertex, curve: readonly Vertex[], segmentLength: number): Command[] {
  const commands: Command[] = [];
  const end = curve[2];
  let [start, a, b]: Vertex[] = [from, curve[0], curve[1]];
  for (let left = splitCount(from, end, segmentLength); left > 0; left -= 1) {
    const t = 1 / left;
    const startA = midpoint(start, a, t);
    const ab = midpoint(a, b, t);
    const bEnd = midpoint(b, end, t);
    const inner = midpoint(startA, ab, t);
    const outer = midpoint(ab, bEnd, t);
    const split = midpoint(inner, outer, t);
    commands.push(['C', startA, inner, split]);
    [start, a, b] = [split, outer, bEnd];
  }
  return commands;
}

export function parsePath(outline: string, segmentLength: number): Command[] {
  const tokens = outline.match(PATH_TOKENS) ?? [];
  const commands: Command[] = [];
  let index = 0;
  let name = '';
  let pen: Vertex = [0, 0];
  let subpathStart: Vertex = [0, 0];
  const readVertex = (): Vertex => [Number(tokens[index++]), Number(tokens[index++])];

  while (index < tokens.length) {
    if (PATH_COMMAND.test(tokens[index])) name = tokens[index++];
    if (name === 'Z') {
      if (Math.hypot(subpathStart[0] - pen[0], subpathStart[1] - pen[1]) > CLOSED_GAP) {
        commands.push(...splitLine(pen, subpathStart, segmentLength));
      }
      commands.push(['Z']);
      pen = subpathStart;
    } else if (name === 'M') {
      pen = subpathStart = readVertex();
      commands.push(['M', pen]);
      name = 'L';
    } else if (name === 'L') {
      const to = readVertex();
      commands.push(...splitLine(pen, to, segmentLength));
      pen = to;
    } else {
      const curve = [readVertex(), readVertex(), readVertex()];
      commands.push(...splitCurve(pen, curve, segmentLength));
      pen = curve[2];
    }
  }
  return commands;
}

const roundToHalf = (value: number) => Math.round(value * HALF_UNIT_STEPS) / HALF_UNIT_STEPS;

export class Contour<Key extends string, Weights> {
  private readonly segments: Segment<Weights>[];
  private readonly drawn: string[];
  private readonly lastValues: number[];
  private readonly movers: number;
  private readonly scratch: Point = { x: 0, y: 0 };

  constructor(
    private readonly path: Element,
    private readonly skin: Skin<Key, Weights>,
    private readonly flexProbes: FlexProbes<Key>,
    segmentLength = DEFAULT_SEGMENT_LENGTH,
  ) {
    const commands = parsePath(path.getAttribute('d') ?? '', segmentLength);
    this.segments = commands.map(([command, ...vertices]) => ({
      command,
      points: vertices.map(([x, y]) => ({ x, y, weights: skin.weigh(x, y) })),
      movers: 0,
    }));
    for (const segment of this.segments) segment.movers = this.findMovers(segment, flexProbes);
    this.movers = this.segments.reduce((all, { movers }) => all | movers, 0);
    this.drawn = this.segments.map(() => '');
    this.lastValues = flexProbes.keys.map(() => Number.NaN);
  }

  draw(params: Params<Key>): void {
    const changed = this.takeChanges(params);
    if (!(changed & this.movers)) return;
    this.segments.forEach((segment, index) => {
      if (this.drawn[index] && !(changed & segment.movers)) return;
      this.drawn[index] = this.drawSegment(segment, params);
    });
    this.path.setAttribute('d', this.drawn.join(''));
  }

  private takeChanges(params: Params<Key>): number {
    let changed = 0;
    this.flexProbes.keys.forEach((key, index) => {
      if (params[key] === this.lastValues[index]) return;
      changed |= 1 << index;
      this.lastValues[index] = params[key];
    });
    return changed;
  }

  private drawSegment({ command, points }: Segment<Weights>, params: Params<Key>): string {
    let text = command;
    for (const point of points) {
      const { x, y } = this.bendPoint(point, params);
      text += `${roundToHalf(x)} ${roundToHalf(y)} `;
    }
    return text;
  }

  private bendPoint(point: Segment<Weights>['points'][number], params: Params<Key>): Point {
    this.scratch.x = point.x;
    this.scratch.y = point.y;
    this.skin.bend(params, point.weights, this.scratch);
    return this.scratch;
  }

  private findMovers({ points }: Segment<Weights>, { rest, probes }: FlexProbes<Key>): number {
    let movers = 0;
    for (const point of points) {
      const { x, y } = this.bendPoint(point, rest);
      for (const { bit, params } of probes) {
        if (movers & bit) continue;
        const moved = this.bendPoint(point, params);
        if (Math.abs(moved.x - x) + Math.abs(moved.y - y) > VISIBLE_SHIFT) movers |= bit;
      }
    }
    return movers;
  }
}
