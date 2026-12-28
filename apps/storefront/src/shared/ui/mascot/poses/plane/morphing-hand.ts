import { lerp, type Vertex } from '@/shared/ui/mascot/engine/geometry';
import { findParts, setShown, writeAttribute } from '@/shared/ui/mascot/engine/svg-part';
import { HALF_LINE, mixLine, ribbon, smoothRun } from './drawn-line';

export interface HandForm {
  outline: readonly Vertex[];
  fingers: readonly (readonly Vertex[])[];
}

const CUFF_DEPTH = 40;

const fingerWidth = (share: number) => lerp(0.92, 0.66, share);

export class MorphingHand {
  private readonly palms: Element[];
  private readonly cuffs: Element[];
  private readonly grips: Element[];
  private readonly fingers: Element[][];

  constructor(
    private readonly hands: readonly Element[],
    private readonly ghosts: readonly Element[],
    private readonly forms: readonly HandForm[],
    private readonly gripsUntil = -1,
  ) {
    this.palms = [...hands.flatMap((hand) => findParts(hand, 'palm')), ...ghosts];
    this.cuffs = hands.flatMap((hand) => findParts(hand, 'cuff'));
    this.grips = hands.flatMap((hand) => findParts(hand, 'grip'));
    this.fingers = hands.map((hand) => findParts(hand, 'finger'));
  }

  draw([x, y]: Vertex, degrees: number, at: number): void {
    const { outline, fingers } = this.formAt(at);
    const line = `M${smoothRun(outline)}`;
    for (const palm of this.palms) writeAttribute(palm, 'd', line);

    const reach = ((outline[outline.length - 1][1] - outline[0][1]) / 2 - HALF_LINE).toFixed(1);
    const cuff = `M4 -${reach}A${CUFF_DEPTH} ${reach} 0 0 0 4 ${reach}Z`;
    for (const element of this.cuffs) writeAttribute(element, 'd', cuff);

    const transform = `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${degrees.toFixed(2)})`;
    for (const element of [...this.hands, ...this.ghosts])
      writeAttribute(element, 'transform', transform);

    const isGripping = at <= this.gripsUntil;
    for (const grip of this.grips) setShown(grip, isGripping);
    for (const drawn of this.fingers)
      drawn.forEach((finger, index) => {
        setShown(finger, !isGripping);
        writeAttribute(finger, 'd', ribbon(fingers[index], fingerWidth));
      });
  }

  outlineAt(at: number): readonly Vertex[] {
    return this.formAt(at).outline;
  }

  private formAt(at: number): HandForm {
    const from = Math.min(this.forms.length - 2, Math.max(0, Math.floor(at)));
    const [start, end] = [this.forms[from], this.forms[from + 1]];
    return {
      outline: mixLine(start.outline, end.outline, at - from),
      fingers: start.fingers.map((finger, index) => mixLine(finger, end.fingers[index], at - from)),
    };
  }
}
