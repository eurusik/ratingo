import { EyeParts, placePupil, type Glance, type PupilShape } from './eye-parts';
import { formatVertex, lerp, mixVertex, ramp, type Vertex } from './geometry';
import { findPart, setShown, writeAttribute } from './svg-part';

type Curve = readonly [Vertex, Vertex, Vertex, Vertex];
type Crease = readonly [Vertex, Vertex, Vertex];

export interface HeavyLidShape {
  open: Curve;
  low: Curve;
  shut: Curve;
  crease?: Crease;
  creaseCorner?: 0 | 3;
  pupil: PupilShape;
  facing?: Pick<PupilShape, 'cx' | 'cy'>;
  growth: number;
  lineWidth: number;
  shutWidth: number;
}

export interface HeavyLidLook extends Glance {
  blink: number;
  frown: number;
}

const SHUT = 0.985;
const CREASE_GONE = 0.97;
const CREASE_POINTS = 10;
const CREASE_WIDTH = 6.5;
const CREASE_TAPER = 5;
const DRAWN_TOLERANCE = 0.004;
const DRAWN_GAZE_TOLERANCE = 0.5;

function mixCurve(from: Curve, to: Curve, t: number): Curve {
  return [
    mixVertex(from[0], to[0], t),
    mixVertex(from[1], to[1], t),
    mixVertex(from[2], to[2], t),
    mixVertex(from[3], to[3], t),
  ];
}

function creaseOutline([start, bend, end]: Crease, length: number): string {
  const left: Vertex[] = [];
  const right: Vertex[] = [];
  for (let index = 0; index <= CREASE_POINTS; index += 1) {
    const share = index / CREASE_POINTS;
    const t = share * length;
    const at = (axis: 0 | 1) =>
      (1 - t) ** 2 * start[axis] + 2 * t * (1 - t) * bend[axis] + t * t * end[axis];
    const slope = (axis: 0 | 1) =>
      (1 - t) * (bend[axis] - start[axis]) + t * (end[axis] - bend[axis]);
    const steepness = Math.hypot(slope(0), slope(1)) || 1;
    const width = CREASE_WIDTH - CREASE_TAPER * share;
    const sideX = (-slope(1) / steepness) * width;
    const sideY = (slope(0) / steepness) * width;
    left.push([at(0) + sideX, at(1) + sideY]);
    right.unshift([at(0) - sideX, at(1) - sideY]);
  }
  return `M${[...left, ...right].map(formatVertex).join('L')}Z`;
}

export class HeavyLidEye {
  private readonly parts: EyeParts;
  private readonly crease?: Element;
  private readonly live: Element;
  private readonly drawn: Element | null;
  private lastLook = '';

  constructor(
    eye: Element,
    private readonly shape: HeavyLidShape,
  ) {
    this.parts = new EyeParts(eye);
    this.live = findPart(eye, 'live');
    this.drawn = eye.querySelector('[data-part="drawn"]');
    if (shape.crease) this.crease = findPart(eye, 'crease');
  }

  draw(look: HeavyLidLook): void {
    const signature = [look.blink, look.frown, look.look, look.lookY, look.meet].join();
    if (signature === this.lastLook) return;
    this.lastLook = signature;
    if (this.showDrawnEye(look)) return;
    this.drawPupil(look);
    this.drawLids(look.blink);
    this.drawCrease(look);
  }

  private showDrawnEye({ blink, look, lookY, meet }: HeavyLidLook): boolean {
    if (!this.drawn) return false;
    const isShut =
      1 - blink < DRAWN_TOLERANCE &&
      meet < DRAWN_TOLERANCE &&
      Math.abs(look) + Math.abs(lookY) < DRAWN_GAZE_TOLERANCE;
    setShown(this.drawn, isShut);
    setShown(this.live, !isShut);
    return isShut;
  }

  private drawPupil(glance: Glance): void {
    const { pupil, facing = pupil, growth } = this.shape;
    this.parts.drawPupil(placePupil(pupil, facing, glance, 1 + growth * glance.meet));
  }

  private drawLids(blink: number): void {
    const { open, low, shut, lineWidth, shutWidth } = this.shape;
    const lid = mixCurve(open, shut, blink);
    const [, lowA, lowB] = mixCurve(low, shut, ramp(0.2, 0.88, blink));
    const top = `M${formatVertex(lid[0])}C${lid.slice(1).map(formatVertex).join(' ')}`;
    const under = `C${[lowB, lowA, lid[0]].map(formatVertex).join(' ')}Z`;
    this.parts.drawWhite(top + under);
    this.parts.drawLines(blink > SHUT ? top : top + under, lerp(lineWidth, shutWidth, blink));
  }

  private drawCrease({ blink, frown }: HeavyLidLook): void {
    const { crease, creaseCorner = 0, open, shut } = this.shape;
    if (!this.crease || !crease) return;
    const length = Math.max(0, 1 - 1.25 * frown) * (1 - ramp(0.5, 0.88, blink));
    const isVisible = blink < CREASE_GONE && length > 0.02;
    setShown(this.crease, isVisible);
    if (!isVisible) return;
    const lidCorner = mixVertex(open[creaseCorner], shut[creaseCorner], blink);
    const dx = lidCorner[0] - open[creaseCorner][0];
    const dy = lidCorner[1] - open[creaseCorner][1];
    const follow = (vertex: Vertex): Vertex => {
      const [x, y] = mixVertex(vertex, crease[0], blink);
      return [x + dx, y + dy];
    };
    const moved: Crease = [follow(crease[0]), follow(crease[1]), follow(crease[2])];
    writeAttribute(this.crease, 'd', creaseOutline(moved, length));
  }
}
