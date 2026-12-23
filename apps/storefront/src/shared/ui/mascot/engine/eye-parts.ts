import { findPart, findParts, writeAttribute, writeNumber } from './svg-part';

export interface PupilShape {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export interface Glance {
  look: number;
  lookY: number;
  meet: number;
}

const MEETING_LIFT = 4;

export function placePupil(
  pupil: PupilShape,
  facing: Pick<PupilShape, 'cx' | 'cy'>,
  { look, lookY, meet }: Glance,
  size: number,
): PupilShape {
  return {
    cx: pupil.cx + (facing.cx - pupil.cx) * meet + look,
    cy: pupil.cy + (facing.cy - MEETING_LIFT - pupil.cy) * meet + lookY,
    rx: pupil.rx * size,
    ry: pupil.ry * size,
  };
}

export class EyeParts {
  readonly lines: Element;
  private readonly whites: Element[];
  private readonly pupil: Element;

  constructor(eye: Element) {
    this.lines = findPart(eye, 'lines');
    this.whites = findParts(eye, 'white');
    this.pupil = findPart(eye, 'pupil');
  }

  drawWhite(outline: string): void {
    for (const white of this.whites) writeAttribute(white, 'd', outline);
  }

  drawLines(outline: string, width: number): void {
    writeAttribute(this.lines, 'd', outline);
    writeNumber(this.lines, 'stroke-width', width);
  }

  drawPupil({ cx, cy, rx, ry }: PupilShape): void {
    writeNumber(this.pupil, 'cx', cx);
    writeNumber(this.pupil, 'cy', cy);
    writeNumber(this.pupil, 'rx', rx);
    writeNumber(this.pupil, 'ry', ry);
  }
}
