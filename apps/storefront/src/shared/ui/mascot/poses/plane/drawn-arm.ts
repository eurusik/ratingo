import {
  formatVertex,
  lerp,
  mixVertex,
  ramp,
  type Vertex,
} from '@/shared/ui/mascot/engine/geometry';
import { findParts, writeAttribute } from '@/shared/ui/mascot/engine/svg-part';
import { growingRibbon, mixLine, normalsOf, pushed, ribbon, smoothRun } from './drawn-line';

export interface ArmDrawing {
  cuff: readonly Vertex[];
  wrist: Vertex;
  hand: number;
  over: readonly Vertex[];
  under: readonly Vertex[];
  shadeOver: readonly number[];
  shadeUnder: readonly number[];
  fold: readonly Vertex[];
  crease: readonly Vertex[];
  armpit: readonly Vertex[];
}

export interface WristPlace {
  wrist: Vertex;
  hand: number;
}

export interface ArmPose {
  at: number;
  raised: number;
  move: (place: WristPlace) => WristPlace;
  paw: readonly Vertex[];
}

interface ArmTips {
  root: number;
  armpit: (at: number) => number;
  creaseJoint: number;
  creaseJoined: (at: number) => number;
  crossedByPaw: (at: number) => number;
}

type Side = 'over' | 'under';

type Bend = (point: Vertex, share: number) => Vertex;

const FOLD_SHADE_DEPTH = 120;
const FOLD_SHADED_FROM = 5;
const SHADE_SMOOTHNESS = 5;
const PAW_CLEARANCE = 58;
const HELD_BY_WRIST = { over: [0.35, 1], under: [0.65, 0] } as const;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

const turned = ([x, y]: Vertex, degrees: number): Vertex => {
  const [cos, sin] = [Math.cos(radians(degrees)), Math.sin(radians(degrees))];
  return [x * cos - y * sin, x * sin + y * cos];
};

const toWrist = ([x, y]: Vertex, { wrist, hand }: WristPlace): Vertex =>
  turned([x - wrist[0], y - wrist[1]], -hand);

const fromWrist = (point: Vertex, { wrist, hand }: WristPlace): Vertex => {
  const [x, y] = turned(point, hand);
  return [x + wrist[0], y + wrist[1]];
};

function wristWeight(side: Side, share: number): number {
  const [free, held] = HELD_BY_WRIST[side];
  return held > free ? ramp(free, held, share) : 1 - ramp(held, free, share);
}

const mixNumbers = (from: readonly number[], to: readonly number[], t: number) =>
  from.map((value, index) => lerp(value, to[index], t));

interface HeldDrawing extends ArmDrawing {
  heldCuff: readonly Vertex[];
  heldOver: readonly Vertex[];
  heldUnder: readonly Vertex[];
}

const held = (drawing: ArmDrawing): HeldDrawing => ({
  ...drawing,
  heldCuff: drawing.cuff.map((point) => toWrist(point, drawing)),
  heldOver: drawing.over.map((point) => toWrist(point, drawing)),
  heldUnder: drawing.under.map((point) => toWrist(point, drawing)),
});

function mixDrawing(from: HeldDrawing, to: HeldDrawing, t: number): HeldDrawing {
  const line = (key: Exclude<keyof HeldDrawing, 'wrist' | 'hand' | 'shadeOver' | 'shadeUnder'>) =>
    mixLine(from[key], to[key], t);
  return {
    cuff: line('cuff'),
    wrist: mixVertex(from.wrist, to.wrist, t),
    hand: lerp(from.hand, to.hand, t),
    over: line('over'),
    under: line('under'),
    shadeOver: mixNumbers(from.shadeOver, to.shadeOver, t),
    shadeUnder: mixNumbers(from.shadeUnder, to.shadeUnder, t),
    fold: line('fold'),
    crease: line('crease'),
    armpit: line('armpit'),
    heldCuff: line('heldCuff'),
    heldOver: line('heldOver'),
    heldUnder: line('heldUnder'),
  };
}

const foldWidth = (share: number) => 0.07 + 0.85 * ramp(0, 0.6, share);
const creaseWidth = (share: number) => lerp(0.16, 0.96, share);

function shadeOf(
  line: readonly Vertex[],
  depths: readonly number[],
  fold: readonly Vertex[] = [],
): string {
  const first = depths.findIndex((depth) => Math.abs(depth) > 0.5);
  if (first < 0) return '';
  const start = Math.max(0, first - 1);
  const last = line.length - 1;
  const reach = Math.min(1, Math.abs(depths[last]) / FOLD_SHADE_DEPTH);
  const alongFold = [...fold].reverse().map((point) => mixVertex(line[last], point, reach));
  const inner = pushed(line, normalsOf(line, SHADE_SMOOTHNESS), (index) => depths[index])
    .slice(start)
    .reverse();
  return `M${smoothRun([...line.slice(start), ...alongFold])}L${smoothRun(inner)}Z`;
}

export class DrawnArm {
  private readonly parts: Record<
    'rim' | 'shade' | 'fur' | 'cuff' | 'crease' | 'fold' | 'armpit',
    Element[]
  >;
  private readonly drawings: readonly HeldDrawing[];
  private readonly raised: HeldDrawing | null;

  constructor(
    root: Element,
    private readonly ghosts: readonly Element[],
    drawings: readonly ArmDrawing[],
    private readonly tips: ArmTips,
    raised?: ArmDrawing,
  ) {
    const parts = (name: string) => findParts(root, name);
    this.parts = {
      rim: parts('rim'),
      shade: parts('shade'),
      fur: parts('fur'),
      cuff: parts('cuff'),
      crease: parts('crease'),
      fold: parts('fold'),
      armpit: parts('armpit'),
    };
    this.drawings = drawings.map(held);
    this.raised = raised ? held(raised) : null;
  }

  draw({ at, raised, move, paw }: ArmPose, bend: Bend): WristPlace {
    const drawing = this.drawingAt(at, raised);
    const place = move(drawing);
    const over = this.sideOf(drawing, 'over', place, bend);
    const under = this.sideOf(drawing, 'under', place, bend);
    const armpit = this.tips.armpit(at) * (1 - raised);
    const line = (points: readonly Vertex[]) => points.map((point) => bend(point, 1));
    const fold = line(drawing.fold);
    const hand = { hand: place.hand, wrist: bend(place.wrist, 1) };
    const clearance = this.clearanceOf(
      over,
      paw.map((point) => fromWrist(point, hand)),
      at,
    );

    const fur = `M${smoothRun(over)}L${smoothRun(under)}Z`;
    for (const ghost of this.ghosts) writeAttribute(ghost, 'd', fur);
    this.write('fur', fur);
    this.write(
      'rim',
      ribbon(
        over,
        (share) =>
          ramp(-0.01, this.tips.root, share) * clearance[Math.round(share * (over.length - 1))],
      ) + ribbon(under, (share) => (armpit ? 1 - ramp(1 - armpit, 1, share) : 1)),
    );
    this.write(
      'shade',
      shadeOf(over, drawing.shadeOver) +
        shadeOf(under, drawing.shadeUnder, fold.slice(FOLD_SHADED_FROM)),
    );
    this.write('fold', growingRibbon(fold, foldWidth));
    this.write('crease', growingRibbon(this.joined(line(drawing.crease), under, at), creaseWidth));
    this.write('armpit', growingRibbon(line(drawing.armpit), creaseWidth));

    const [start, ...rest] = drawing.heldCuff.map((point) => formatVertex(fromWrist(point, hand)));
    this.write('cuff', `M${start}C${rest.slice(0, 3).join(' ')}L${rest.slice(3).join('L')}Z`);
    return hand;
  }

  private joined(crease: readonly Vertex[], under: readonly Vertex[], at: number): Vertex[] {
    const [x, y] = crease[crease.length - 1];
    const joint = under[this.tips.creaseJoint];
    const share = this.tips.creaseJoined(at);
    return crease.map(([cx, cy]): Vertex => [
      cx + (joint[0] - x) * share,
      cy + (joint[1] - y) * share,
    ]);
  }

  private clearanceOf(line: readonly Vertex[], paw: readonly Vertex[], at: number): number[] {
    const crossed = this.tips.crossedByPaw(at);
    if (!crossed) return line.map(() => 1);
    return line.map(([x, y]) => {
      const distance = Math.min(...paw.map(([px, py]) => Math.hypot(px - x, py - y)));
      return lerp(1, ramp(0, PAW_CLEARANCE, distance), crossed);
    });
  }

  private write(name: keyof DrawnArm['parts'], path: string): void {
    for (const part of this.parts[name]) writeAttribute(part, 'd', path);
  }

  private drawingAt(at: number, raised: number): HeldDrawing {
    const from = Math.min(this.drawings.length - 2, Math.max(0, Math.floor(at)));
    const drawing = mixDrawing(this.drawings[from], this.drawings[from + 1], at - from);
    return this.raised && raised ? mixDrawing(drawing, this.raised, raised) : drawing;
  }

  private sideOf(drawing: HeldDrawing, side: Side, place: WristPlace, bend: Bend): Vertex[] {
    const free = drawing[side];
    const kept = side === 'over' ? drawing.heldOver : drawing.heldUnder;
    return free.map((point, index) => {
      const share = index / (free.length - 1);
      const fromRoot = side === 'over' ? share : 1 - share;
      return bend(
        mixVertex(point, fromWrist(kept[index], place), wristWeight(side, share)),
        fromRoot,
      );
    });
  }
}
