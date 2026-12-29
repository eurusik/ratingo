import { clamp, formatVertex, lerp, type Vertex } from '@/shared/ui/mascot/engine/geometry';
import { findPart, findParts, setShown, writeAttribute } from '@/shared/ui/mascot/engine/svg-part';
import { mixColor, rotated, turnFacing, type Solid, type Turn } from './solid-turn';

export interface StampPlace {
  knob: Vertex;
  turn: Turn;
}

const HALF_LENGTH = 314;
const HALF_DEPTH = 73;
const BLOCK = { top: 0, bottom: -148 };
const PAD = { top: BLOCK.bottom, bottom: -194 };
const NECK = { foot: 88, top: 64, height: 130 };
const KNOB = { height: 214, across: 143, tall: 120 };

const LIGHT: Solid = [-0.12, 0.72, 0.68];
const BLUE = { dark: [0, 84, 184] as Solid, bright: [16, 148, 255] as Solid };
const PALE = { dark: [116, 184, 240] as Solid, bright: [190, 230, 255] as Solid };

const ROUND = 28;
const NARROWING = { across: 0.95, deep: 0.92 };
const EDGE_INSET = 7;

type Face = readonly [normal: Solid, corners: readonly Solid[]];

function boxFaces(
  top: number,
  bottom: number,
  narrowing = { across: 1, deep: 1 },
): readonly Face[] {
  const [l, d] = [HALF_LENGTH, HALF_DEPTH];
  const [tl, td] = [l * narrowing.across, d * narrowing.deep];
  return [
    [
      [0, 1, 0],
      [
        [-tl, top, -td],
        [tl, top, -td],
        [tl, top, td],
        [-tl, top, td],
      ],
    ],
    [
      [0, -1, 0],
      [
        [-l, bottom, d],
        [l, bottom, d],
        [l, bottom, -d],
        [-l, bottom, -d],
      ],
    ],
    [
      [0, 0, 1],
      [
        [-tl, top, td],
        [tl, top, td],
        [l, bottom, d],
        [-l, bottom, d],
      ],
    ],
    [
      [0, 0, -1],
      [
        [tl, top, -td],
        [-tl, top, -td],
        [-l, bottom, -d],
        [l, bottom, -d],
      ],
    ],
    [
      [1, 0, 0],
      [
        [tl, top, td],
        [tl, top, -td],
        [l, bottom, -d],
        [l, bottom, d],
      ],
    ],
    [
      [-1, 0, 0],
      [
        [-tl, top, -td],
        [-tl, top, td],
        [-l, bottom, d],
        [-l, bottom, -d],
      ],
    ],
  ];
}

const ring = (radius: number, height: number): Solid[] =>
  Array.from({ length: ROUND }, (_, index) => {
    const angle = (index / ROUND) * 2 * Math.PI;
    return [radius * Math.cos(angle), height, radius * Math.sin(angle)];
  });

const BLOCK_FACES = boxFaces(BLOCK.top, BLOCK.bottom, NARROWING);
const PAD_FACES = boxFaces(PAD.top, PAD.bottom);
const NECK_FOOT = ring(NECK.foot, 0);
const NECK_TOP = ring(NECK.top, NECK.height);

const turnOf = (yaw: number, pitch: number, roll: number): Turn => {
  const [a, b, c] = [yaw, pitch, roll].map((degrees) => (degrees * Math.PI) / 180);
  const spin = ([x, y, z]: Solid): Solid => {
    const [x1, z1] = [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];
    const [y2, z2] = [y * Math.cos(b) - z1 * Math.sin(b), y * Math.sin(b) + z1 * Math.cos(b)];
    return [x1 * Math.cos(c) - y2 * Math.sin(c), x1 * Math.sin(c) + y2 * Math.cos(c), z2];
  };
  return turnFacing(spin([0, 1, 0]), spin([1, 0, 0]));
};

export const HELD: StampPlace = { knob: [1868, 1113], turn: turnOf(21, 17, 0.6) };
export const CLASPED: StampPlace = { knob: [1788, 1108], turn: turnOf(21, 17, -5.4) };
export const PATTED: StampPlace = { knob: [1777, 1106], turn: turnOf(21, 17, -5.4) };
export const INSPECTED: StampPlace = {
  knob: [2645, 552],
  turn: turnFacing([0.834, 0.2345, -0.5], [0.55, -0.42, 0.72]),
};
export const BREATHED: StampPlace = {
  knob: [2178, 966],
  turn: turnFacing([0.76, -0.1, -0.64], [-0.4, -0.9, -0.3]),
};
export const POLISHED: StampPlace = {
  knob: [1552, 1190],
  turn: turnFacing([-0.82, 0.188, -0.54], [-0.03, 0.93, 0.37]),
};

const outlineOf = (points: readonly Vertex[]) => `M${points.map(formatVertex).join('L')}Z`;

function hull(points: readonly Vertex[]): Vertex[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const side = (from: readonly Vertex[]) => {
    const kept: Vertex[] = [];
    for (const point of from) {
      while (kept.length > 1) {
        const [[ax, ay], [bx, by]] = [kept[kept.length - 2], kept[kept.length - 1]];
        if ((bx - ax) * (point[1] - ay) - (by - ay) * (point[0] - ax) > 0) break;
        kept.pop();
      }
      kept.push(point);
    }
    return kept.slice(0, -1);
  };
  return [...side(sorted), ...side(sorted.reverse())];
}

const glow = (normal: Solid) =>
  clamp((normal[0] * LIGHT[0] + normal[1] * LIGHT[1] + normal[2] * LIGHT[2] + 0.35) / 1.3);

export class SolidStamp {
  private readonly boxes: { group: Element; faces: Element[] }[];
  private readonly edge: Element;
  private readonly outline: Element;
  private readonly neck: Element;
  private readonly knob: Element;
  private readonly shine: Element;
  private readonly handle: Element;
  private readonly body: Element;
  private readonly rims: Record<'body' | 'neck' | 'knob', Element[]>;

  constructor(art: Element) {
    const stamp = findPart(art, 'stamp');
    this.body = findPart(stamp, 'blocks');
    this.handle = findPart(stamp, 'handle');
    this.boxes = ['pad', 'block'].map((name) => {
      const group = findPart(stamp, name);
      return { group, faces: findParts(group, 'face') };
    });
    this.edge = findPart(stamp, 'edge');
    this.outline = findPart(stamp, 'outline');
    this.neck = findPart(stamp, 'neck');
    this.knob = findPart(stamp, 'knob');
    this.shine = findPart(stamp, 'shine');
    this.rims = {
      body: findParts(art, 'stampBody'),
      neck: findParts(art, 'stampNeck'),
      knob: findParts(art, 'stampKnob'),
    };
  }

  draw({ knob, turn }: StampPlace): void {
    const project = ([x, y, z]: Solid): Vertex => {
      const [right, up] = rotated([x, y - KNOB.height, z], turn);
      return [knob[0] + right, knob[1] - up];
    };
    const axis = rotated([0, 1, 0], turn);
    this.stack(axis[2] > 0);
    this.drawBox(0, PAD_FACES, PALE, turn, project);
    this.drawBox(1, BLOCK_FACES, BLUE, turn, project);
    this.drawEdge(turn, project);

    const neck = hull([...NECK_FOOT, ...NECK_TOP].map(project));
    writeAttribute(this.neck, 'd', outlineOf(neck));
    this.drawKnob(knob, axis);

    const corners = [...PAD_FACES[1][1], ...PAD_FACES[0][1], ...BLOCK_FACES[0][1]].map(project);
    const blocks = outlineOf(hull(corners));
    writeAttribute(this.outline, 'd', blocks);
    for (const body of this.rims.body) writeAttribute(body, 'd', blocks);
    for (const stem of this.rims.neck) writeAttribute(stem, 'd', outlineOf(neck));
    for (const name of ['rx', 'ry', 'transform'])
      for (const ball of this.rims.knob)
        writeAttribute(ball, name, this.knob.getAttribute(name) ?? '');
  }

  private stack(isHandleNearer: boolean): void {
    const stamp = this.body.parentElement ?? this.body.parentNode;
    const last = isHandleNearer ? this.handle : this.body;
    if (stamp && stamp.lastElementChild !== last) stamp.appendChild(last);
    const [pad, block] = this.boxes;
    const nearer = isHandleNearer ? block.group : pad.group;
    if (this.outline.previousElementSibling !== nearer)
      this.body.insertBefore(nearer, this.outline);
  }

  private drawBox(
    index: number,
    faces: readonly Face[],
    colors: typeof BLUE,
    turn: Turn,
    project: (solid: Solid) => Vertex,
  ): void {
    faces.forEach(([normal, corners], faceIndex) => {
      const element = this.boxes[index].faces[faceIndex];
      const facing = rotated(normal, turn);
      const isSeen = facing[2] > 0.004;
      setShown(element, isSeen);
      if (!isSeen) return;
      writeAttribute(element, 'd', outlineOf(corners.map(project)));
      writeAttribute(element, 'fill', mixColor(colors.dark, colors.bright, glow(facing)));
    });
  }

  private drawEdge(turn: Turn, project: (solid: Solid) => Vertex): void {
    const front = rotated([0, 0, 1], turn)[2];
    const top = rotated([0, 1, 0], turn)[2];
    const isSeen = front > 0.05 && top > 0;
    setShown(this.edge, isSeen);
    if (!isSeen) return;
    const [half, deep] = [HALF_LENGTH * NARROWING.across, HALF_DEPTH * NARROWING.deep];
    const ends = [-half + EDGE_INSET, half - EDGE_INSET].map((x) => project([x, 0, deep]));
    writeAttribute(this.edge, 'd', `M${ends.map(formatVertex).join('L')}`);
  }

  private drawKnob([x, y]: Vertex, axis: Solid): void {
    const flat = Math.hypot(axis[0], axis[1]);
    const tall = Math.sqrt((KNOB.tall * flat) ** 2 + (KNOB.across * axis[2]) ** 2);
    const lean = flat < 0.02 ? 0 : (Math.atan2(axis[0], axis[1]) * 180) / Math.PI;
    writeAttribute(this.knob, 'rx', KNOB.across.toFixed(1));
    writeAttribute(this.knob, 'ry', tall.toFixed(1));
    writeAttribute(
      this.knob,
      'transform',
      `translate(${formatVertex([x, y])}) rotate(${lean.toFixed(1)})`,
    );
    const reach = lerp(0.92, 1, tall / KNOB.across);
    writeAttribute(
      this.shine,
      'transform',
      `translate(${formatVertex([x + 68 * reach, y - 50 * reach])}) rotate(-32)`,
    );
  }
}
