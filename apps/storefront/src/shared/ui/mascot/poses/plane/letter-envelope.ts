import {
  formatVertex,
  lerp,
  mixVertex,
  ramp,
  type Vertex,
} from '@/shared/ui/mascot/engine/geometry';
import { findPart, setShown, writeAttribute } from '@/shared/ui/mascot/engine/svg-part';

interface Placement {
  across: Vertex;
  down: Vertex;
  grip: Vertex;
}

const PLACES: readonly Placement[] = [
  { across: [605, -83], down: [102, 254], grip: [0.27, -0.4] },
  { across: [592, 60], down: [-20, 300], grip: [0.2, -0.06] },
  { across: [580, 40], down: [-30, 372], grip: [0.0, 0.52] },
  { across: [570, 76], down: [-62, 376], grip: [-0.022, 0.72] },
];
const APEX_CLOSED = 0.47;
const APEX_OPEN = -0.42;
const SHEET_FROM_LEFT = 0.145;
const SHEET_FROM_TOP = 25;
const SHEET_PEEK = 95;
const SHEET_TUCKED = 90;
const SHEET_WIDTH = 422;
const SHEET_ANGLE = 0.07;
const SHEET_LEAN = 0.27;

export interface EnvelopeHold {
  palm: Vertex;
  at: number;
  flap: number;
  grab: number;
  pinch: Vertex;
}

const line = (points: readonly Vertex[]) => `M${points.map(formatVertex).join('L')}`;

type PointOnEnvelope = (right: number, below: number) => Vertex;

function placementAt(at: number): Placement {
  const index = Math.min(PLACES.length - 2, Math.floor(at));
  const [from, to] = [PLACES[index], PLACES[index + 1]];
  const mixed = (key: keyof Placement) => mixVertex(from[key], to[key], at - index);
  return { across: mixed('across'), down: mixed('down'), grip: mixed('grip') };
}

function pointsFrom(palm: Vertex, { across, down, grip }: Placement): PointOnEnvelope {
  const left = palm[0] - across[0] * grip[0] - down[0] * grip[1];
  const top = palm[1] - across[1] * grip[0] - down[1] * grip[1];
  return (right, below) => [
    left + across[0] * right + down[0] * below,
    top + across[1] * right + down[1] * below,
  ];
}

export class LetterEnvelope {
  private readonly parts: Record<
    'flap' | 'front' | 'pocket' | 'fold' | 'seams' | 'creases' | 'folds' | 'sheet',
    Element
  >;
  private readonly paper: Element;

  constructor(
    root: Element,
    private readonly rim: Element,
  ) {
    this.parts = {
      flap: findPart(root, 'flap'),
      front: findPart(root, 'front'),
      pocket: findPart(root, 'pocket'),
      fold: findPart(root, 'fold'),
      seams: findPart(root, 'seams'),
      creases: findPart(root, 'creases'),
      folds: findPart(root, 'folds'),
      sheet: findPart(root, 'sheet'),
    };
    this.paper = findPart(root, 'paper');
  }

  draw({ palm, at, flap, grab, pinch }: EnvelopeHold): void {
    const placement = placementAt(at);
    const pointAt = pointsFrom(palm, placement);
    this.drawPaper(pointAt, lerp(APEX_CLOSED, APEX_OPEN, flap));
    this.placeSheet(pointAt(SHEET_FROM_LEFT, 0), placement.across, { flap, grab, pinch });
  }

  private drawPaper(pointAt: PointOnEnvelope, tip: number): void {
    const [topLeft, topRight] = [pointAt(0, 0), pointAt(1, 0)];
    const [bottomLeft, bottomRight] = [pointAt(0, 1), pointAt(1, 1)];
    const apex = pointAt(0.5, APEX_CLOSED);
    const isOpen = tip < 0;
    const outline = `${line([topLeft, topRight, bottomRight, bottomLeft])}Z`;
    const flapOutline = `${line([topLeft, pointAt(0.5, tip), topRight])}Z`;
    const edge = line([topLeft, pointAt(0.5, Math.max(tip, 0)), topRight]);
    setShown(this.parts.flap, isOpen);
    setShown(this.parts.fold, !isOpen);
    writeAttribute(this.parts.flap, 'd', flapOutline);
    writeAttribute(this.parts.fold, 'd', flapOutline);
    writeAttribute(this.parts.front, 'd', outline);
    writeAttribute(this.parts.folds, 'd', outline);
    writeAttribute(this.parts.pocket, 'd', `${line([topLeft, apex, topRight])}Z`);
    writeAttribute(this.parts.seams, 'd', line([bottomLeft, apex, bottomRight]));
    writeAttribute(this.parts.creases, 'd', line([topLeft, apex, topRight]) + edge);
    writeAttribute(this.rim, 'd', isOpen ? outline + flapOutline : outline);
  }

  private placeSheet(
    [left, lip]: Vertex,
    across: Vertex,
    { flap, grab, pinch }: Pick<EnvelopeHold, 'flap' | 'grab' | 'pinch'>,
  ): void {
    const lipAngle = Math.atan2(across[1], across[0]);
    const angle = lerp(lipAngle, SHEET_ANGLE, grab);
    const peeking = SHEET_PEEK * Math.max(0, flap * 2 - 1) - SHEET_FROM_TOP;
    const pulled = lip - pinch[1] + (pinch[0] - left) * Math.tan(SHEET_ANGLE);
    const rise = lerp(peeking, Math.max(-SHEET_FROM_TOP, pulled), grab);
    const lean = SHEET_LEAN * ramp(0, 260, rise);
    const top: Vertex = [left + lean * rise, lip - rise];
    const length = Math.hypot(lean, 1);
    const height = (rise * length + SHEET_TUCKED).toFixed(1);
    writeAttribute(this.paper, 'd', `M0 0H${SHEET_WIDTH}V${height}H0Z`);
    setShown(this.parts.sheet, flap > 0.5);
    const axes = [Math.cos(angle), Math.sin(angle), -lean / length, 1 / length];
    writeAttribute(
      this.parts.sheet,
      'transform',
      `matrix(${axes.map((part) => part.toFixed(4)).join(' ')} ${top[0].toFixed(1)} ${top[1].toFixed(1)})`,
    );
  }
}
