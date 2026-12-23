import { EyeParts, placePupil, type Glance, type PupilShape } from './eye-parts';
import { formatVertex, lerp, mixVertex, ramp, type Vertex } from './geometry';

export interface RoundEyeShape {
  up: readonly Vertex[];
  low: readonly Vertex[];
  facing: Pick<PupilShape, 'cx' | 'cy'>;
  pupil: PupilShape;
  innerSide: 1 | -1;
  growth: number;
  lineWidth: number;
  shutWidth: number;
}

export interface RoundEyeLook extends Glance {
  blink: number;
  lid: number;
  doubt: number;
}

const LID_POINTS = 48;
const LID_TRAVEL = 1.34;
const LID_BOW = 14;
const LID_BOW_X = 0.22;
const LID_BOW_Y = 0.97;
const SHUT = 0.95;

function smoothThrough(points: readonly Vertex[]): string {
  const last = points[points.length - 1];
  const turns = points.slice(1, -1);
  return turns
    .map((turn, index) => {
      const isLastTurn = index === turns.length - 1;
      const end = isLastTurn ? last : mixVertex(turn, points[index + 2], 0.5);
      return `Q${formatVertex(turn)} ${formatVertex(end)}`;
    })
    .join('');
}

export class RoundEye {
  private readonly parts: EyeParts;
  private readonly loop: readonly Vertex[];
  private readonly half: number;
  private lastLook = '';

  constructor(
    eye: Element,
    private readonly shape: RoundEyeShape,
  ) {
    this.parts = new EyeParts(eye);
    const { up, low } = shape;
    this.half = Math.floor(up.length / 2);
    this.loop = [
      ...up.slice(0, this.half + 1).reverse(),
      ...low.slice(1, -1),
      ...up.slice(this.half).reverse(),
    ];
  }

  draw(look: RoundEyeLook): void {
    const signature = [look.blink, look.lid, look.doubt, look.look, look.lookY, look.meet].join();
    if (signature === this.lastLook) return;
    this.lastLook = signature;
    const shutting = lerp(look.lid, 1, look.blink);
    this.drawPupil(look, shutting);
    this.drawLids(shutting, look.doubt);
  }

  private drawPupil(glance: Glance, shutting: number): void {
    const { pupil, facing, growth } = this.shape;
    const size = (1 + growth * glance.meet) * (1 - ramp(0.72, 0.92, shutting));
    this.parts.drawPupil(placePupil(pupil, facing, glance, size));
  }

  private drawLids(shutting: number, doubt: number): void {
    const { innerSide, lineWidth, shutWidth } = this.shape;
    const slant = doubt * (1 - ramp(0.6, 1, shutting)) * innerSide;
    const lowered = shutting * this.half * LID_TRAVEL;
    const from = lowered * (1 - slant);
    const to = this.loop.length - 1 - lowered * (1 + slant);
    const under = Array.from({ length: LID_POINTS + 1 }, (_, index) =>
      this.pointAt(lerp(from, to, index / LID_POINTS)),
    );
    const top = this.lidOver(under, ramp(0.72, 1, shutting));
    const lid = `M${formatVertex(top[0])}${smoothThrough(top)}`;
    const ring = `${lid}${smoothThrough([...under].reverse())}Z`;
    this.parts.drawWhite(ring);
    this.parts.drawLines(shutting > SHUT ? lid : ring, lerp(lineWidth, shutWidth, shutting));
  }

  private lidOver(under: readonly Vertex[], sink: number): Vertex[] {
    const left = under[0];
    const right = under[under.length - 1];
    return under.map((point, index) => {
      const t = index / LID_POINTS;
      const [x, y] = mixVertex(left, right, t);
      const bow = LID_BOW * Math.sin(Math.PI * t) * (1 - sink);
      return mixVertex([x + bow * LID_BOW_X, y - bow * LID_BOW_Y], point, sink);
    });
  }

  private pointAt(position: number): Vertex {
    const index = Math.min(Math.floor(position), this.loop.length - 2);
    return mixVertex(this.loop[index], this.loop[index + 1], position - index);
  }
}
