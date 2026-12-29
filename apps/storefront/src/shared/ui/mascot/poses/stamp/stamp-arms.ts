import {
  formatVertex,
  lerp,
  mixVertex,
  ramp,
  rotateAround,
  type Vertex,
} from '@/shared/ui/mascot/engine/geometry';
import type { Params } from '@/shared/ui/mascot/engine/move';
import { findPart, findParts, writeAttribute } from '@/shared/ui/mascot/engine/svg-part';
import { growingRibbon, ribbon, smoothRun } from '../plane/drawn-line';
import {
  drawingAt,
  mixDrawing,
  type ArmDrawing,
  type LeftArmDrawing,
  type Line,
  type Placed,
  type RightArmDrawing,
} from './arm-drawing';
import {
  away,
  grip,
  heldAtEnd,
  heldAtStart,
  HeldHand,
  release,
  rounded,
  withHand,
  type ReleasedArm,
  type Wrist,
} from './held-hand';
import * as leftArm from './left-arm-drawings';
import * as rightArm from './right-arm-drawings';
import { ACT, type StampKey } from './stamp-params';

const LEFT = {
  holding: release(leftArm.LEFT_HOLDING),
  clasping: release(leftArm.LEFT_CLASPING),
  resting: release(leftArm.LEFT_LIFTING),
  breathing: release(leftArm.LEFT_BREATHING),
  polishing: release(leftArm.LEFT_POLISHING),
  patting: release(leftArm.LEFT_PATTING),
};

const RIGHT = {
  holding: release(rightArm.RIGHT_HOLDING),
  clasping: release(rightArm.RIGHT_CLASPING),
  lifting: release(rightArm.RIGHT_LIFTING),
  breathing: release(rightArm.RIGHT_BREATHING),
  polishing: release(rightArm.RIGHT_POLISHING),
  patting: release(rightArm.RIGHT_PATTING),
};

const LEFT_OFF_KNOB = away(LEFT.clasping, [-120, -5]);
const LEFT_OFF_BLOCK = away(LEFT.breathing, [-120, 50]);
const RIGHT_OFF_END = away(RIGHT.holding, [50, 8]);
const RIGHT_OFF_KNOB = away(RIGHT.clasping, [125, -10]);
const RIGHT_OFF_PAD = away(RIGHT.polishing, [115, 0]);
const RIGHT_UP = away(RIGHT.lifting, [50, -60]);
const RIGHT_RISING = withHand(RIGHT.breathing, mixDrawing(RIGHT.clasping, RIGHT.lifting, 0.5));

const LEFT_WAY: readonly Placed<ReleasedArm<LeftArmDrawing>>[] = [
  [ACT.holding, LEFT.holding],
  [ACT.clasped, LEFT.clasping],
  [1.6, LEFT_OFF_KNOB],
  [2.75, LEFT.resting],
  [ACT.inspecting, LEFT.resting],
  [3.5, LEFT_OFF_BLOCK],
  [ACT.breathing, LEFT.breathing],
  [4, LEFT_OFF_BLOCK],
  [4.6, LEFT_OFF_KNOB],
  [ACT.lowered, LEFT.clasping],
  [5.05, LEFT.clasping],
  [5.7, LEFT.polishing],
  [6.15, LEFT.polishing],
  [7.15, LEFT.holding],
  [ACT.done, LEFT.holding],
];

const RIGHT_WAY: readonly Placed<ReleasedArm<RightArmDrawing>>[] = [
  [ACT.holding, RIGHT.holding],
  [0.3, RIGHT_OFF_END],
  [1, RIGHT_OFF_KNOB],
  [ACT.clasped, RIGHT.clasping],
  [1.55, RIGHT.clasping],
  [2.25, RIGHT_RISING],
  [ACT.inspecting, RIGHT_UP],
  [3.6, RIGHT.breathing],
  [3.95, RIGHT.breathing],
  [4.6, RIGHT.clasping],
  [ACT.lowered, RIGHT.clasping],
  [5.1, RIGHT_OFF_KNOB],
  [5.7, RIGHT_OFF_PAD],
  [ACT.polishing, RIGHT.polishing],
  [6.2, RIGHT_OFF_PAD],
  [6.65, RIGHT_OFF_KNOB],
  [7.1, RIGHT_OFF_END],
  [ACT.done, RIGHT.holding],
];

const LEFT_BEHIND: readonly Vertex[] = [
  [1.6, 2.9],
  [4, 4.6],
];

const RIGHT_BEHIND: readonly Vertex[] = [
  [0.3, 1],
  [5.1, 5.7],
  [6.2, 7.1],
];

const isWithin = (spans: readonly Vertex[], at: number) =>
  spans.some(([from, to]) => at >= from && at < to);

const LEFT_HOLD = { outer: heldAtEnd, inner: (share: number) => share };

const NECK_SIDE: Line = [
  [1240, 1290],
  [1200, 1150],
];

const SHOULDER_JOINT = 20;
const FLANK_START = 24;

const PALM_REACH = 52;
const GIVE = 18;
const PAST_BLOCK = 0.35;
const DETOUR: Vertex = [100, 20];

const RIGHT_ELBOW: Vertex = [2270, 1430];

const creaseWidth = (share: number) => lerp(0.96, 0.14, share);
const foldWidth = (share: number) => lerp(0.98, 0.3, share);
const spurWidth = (share: number) => lerp(0.9, 0.2, share);
const slitWidth = (share: number) => 0.07 + 0.9 * ramp(0, 0.6, share);

type Bend = (point: Vertex) => Vertex;

function sampled(line: Line, at: number): Vertex {
  const from = Math.min(line.length - 2, Math.floor(at));
  return mixVertex(line[from], line[from + 1], at - from);
}

function shadeOutline(contour: Line, { shade, shaded }: ArmDrawing): string {
  const [from, to] = shaded;
  const last = shade.length - 1;
  const along = shade.map((_, index) => sampled(contour, lerp(from, to, index / last)));
  const [dx, dy] = [along[0][0] - shade[0][0], along[0][1] - shade[0][1]];
  const edge = shade.map(([x, y], index): Vertex => {
    const pull = (1 - index / last) ** 3;
    return [x + dx * pull, y + dy * pull];
  });
  return `M${smoothRun(along)}L${smoothRun(edge.reverse())}Z`;
}

const drawnAlong = (line: Line, [dx, dy]: Vertex, pullAt: (share: number) => number): Line =>
  line.map(([x, y], index) => {
    const pull = pullAt(index / (line.length - 1));
    return [x + dx * pull, y + dy * pull];
  });

function followed({ shade, shaded }: ArmDrawing, from: Line, to: Line): Line {
  const [, end] = shaded;
  const [x, y] = sampled(from, end);
  const [nextX, nextY] = sampled(to, end);
  return drawnAlong(shade, [nextX - x, nextY - y], (share) => share ** 2);
}

function bent<Drawing extends ArmDrawing>(drawing: Drawing, bend: Bend): Drawing {
  const entries = Object.entries(drawing).map(([key, value]): [string, unknown] => {
    if (key === 'fingers')
      return [key, (value as readonly Line[]).map((finger) => finger.map(bend))];
    const isLine = Array.isArray(value) && Array.isArray(value[0]);
    return [key, isLine ? (value as Line).map(bend) : value];
  });
  return Object.fromEntries(entries) as unknown as Drawing;
}

const bentWrist = ({ at, turn }: Wrist, bend: Bend): Wrist => ({ at: bend(at), turn });

class ArmParts {
  private readonly parts = new Map<string, Element[]>();

  constructor(private readonly root: Element) {}

  write(name: string, path: string): void {
    let parts = this.parts.get(name);
    if (!parts) this.parts.set(name, (parts = findParts(this.root, name)));
    for (const part of parts) writeAttribute(part, 'd', path);
  }
}

const FLANK: Vertex = [1230, 1562];
const UNDER_ARM: Vertex = [1290, 1490];

const closest = (line: Line, [x, y]: Vertex): Vertex =>
  line.reduce((best, point) =>
    Math.hypot(point[0] - x, point[1] - y) < Math.hypot(best[0] - x, best[1] - y) ? point : best,
  );

const snapped = (line: Line, to: Line): Line => {
  const [x, y] = closest(to, line[0]);
  return drawnAlong(line, [x - line[0][0], y - line[0][1]], () => 1);
};

function createLeftArm(art: Element) {
  const parts = new ArmParts(findPart(art, 'leftArm'));
  const ghosts = findParts(art, 'leftRim');
  const hipShade = findPart(art, 'hipShade');
  const hand = new HeldHand(
    findPart(art, 'leftHand'),
    findParts(art, 'leftPalm'),
    findPart(art, 'stamp'),
    1,
  );

  return ({ act, smack, press }: Params<StampKey>, bend: Bend): Wrist => {
    const free = mixDrawing(drawingAt(LEFT_WAY, act), LEFT.patting, smack);
    const gripped = grip(free, LEFT_HOLD, ({ at: [x, y], turn }) => ({
      at: [x, y + press],
      turn,
    }));
    const arm = bent({ ...gripped, shade: followed(free, free.outer, gripped.outer) }, bend);
    const { outer, inner } = arm;
    const armpit = snapped(arm.armpit, inner);
    const fur = `M${smoothRun(outer)}L${smoothRun([...inner].reverse())}L${NECK_SIDE.map(bend).map(formatVertex).join('L')}Z`;
    const rim = `M${smoothRun(outer)}L${smoothRun([...inner].reverse())}Z`;
    const gusset = arm.gusseted ? `M${smoothRun(armpit)}L${formatVertex(inner[0])}Z` : '';
    for (const ghost of ghosts) writeAttribute(ghost, 'd', rim);
    parts.write('pit', `M${arm.pit.map(formatVertex).join('L')}Z`);
    parts.write('gusset', gusset);
    parts.write(
      'flank',
      `M${[bend(FLANK), closest(outer, bend(UNDER_ARM))].map(formatVertex).join('L')}`,
    );
    parts.write('fur', fur);
    parts.write('shade', shadeOutline(outer, arm));
    parts.write(
      'rim',
      rounded(outer) + ribbon(inner, slitWidth) + growingRibbon(armpit, creaseWidth),
    );
    writeAttribute(
      hipShade,
      'd',
      `M${smoothRun(arm.hip)}L1240 1480L1128 1700L1092 1775L1068 1850L1055 1930L1054 2000Z`,
    );
    hand.draw(arm);
    hand.putBehind(isWithin(LEFT_BEHIND, act));
    return bentWrist(gripped.held, bend);
  };
}

const slanting = (share: number) => 1 - ramp(0, FAR_END, share);

const NEAR_END = 20 / 30;
const FAR_END = 24 / 30;

const FADED = 0.2;
const FULL = 0.45;

const innerWidth =
  ([near, far]: Vertex) =>
  (share: number) =>
    share < FAR_END - 0.03
      ? lerp(ramp(FADED, FULL, near), far, ramp(NEAR_END, NEAR_END + 0.04, share))
      : lerp(far, 1, ramp(FAR_END - 0.03, FAR_END, share));

function createRightArm(art: Element) {
  const parts = new ArmParts(findPart(art, 'rightArm'));
  const ghosts = findParts(art, 'rightRim');
  const patches = findParts(art, 'rightPatch');
  const cuff = findPart(art, 'rightCuff');
  const hand = new HeldHand(
    findPart(art, 'rightHand'),
    findParts(art, 'rightPalm'),
    findPart(art, 'stamp'),
    0.4,
  );

  return ({ act, smack, press, wipe }: Params<StampKey>, bend: Bend): Wrist => {
    const free = mixDrawing(drawingAt(RIGHT_WAY, act), RIGHT.patting, smack);
    const detour = Math.sin(Math.PI * smack);
    const give = GIVE * ramp(PALM_REACH, PALM_REACH + GIVE, press);
    const hold = { outer: (share: number) => free.raised * heldAtStart(share), inner: slanting };
    const move = ({ at: [x, y], turn }: Wrist): Wrist => {
      const point = { x: x + detour * DETOUR[0], y: y + detour * DETOUR[1] + give };
      rotateAround(point, wipe, RIGHT_ELBOW[0], RIGHT_ELBOW[1]);
      return { at: [point.x, point.y], turn: turn + wipe * 0.6 };
    };
    const gripped = grip(free, hold, move);
    const [x, y] = gripped.place([0, 0]);
    const shift: Vertex = [x - free.wrist[0][0], y - free.wrist[0][1]];
    const [[handX, handY]] = gripped.hand;
    const toHand = ([[startX, startY]]: Line): Vertex => [handX - startX, handY - startY];
    const arm = bent(
      {
        ...gripped,
        fold: drawnAlong(free.fold, toHand(free.fold), (share) => 1 - share * free.folded),
        chest: drawnAlong(free.chest, shift, (share) =>
          lerp(lerp(0.1, 0.9, share), 1, free.raised),
        ),
      },
      bend,
    );
    const { outer, inner, ink, raised, shoulder } = arm;
    const contour = [...inner, ...[...outer].reverse().slice(1)];
    const fur = `M${smoothRun(contour)}L${arm.chest.map(formatVertex).join('L')}Z`;
    const joint = inner[SHOULDER_JOINT];
    const armhole = Math.round(arm.armhole);
    const side = [
      ...(armhole ? [] : arm.chest),
      ...inner.slice(armhole),
      ...inner.slice(FLANK_START).reverse(),
      ...arm.side,
    ];
    const patch = `M${smoothRun(shoulder)}L${side.map(formatVertex).join('L')}Z`;
    for (const ghost of ghosts) writeAttribute(ghost, 'd', fur);
    for (const element of patches) writeAttribute(element, 'd', patch);
    parts.write(
      'shoulder',
      rounded(shoulder) +
        (raised > 0 && raised < 1 ? rounded([shoulder[shoulder.length - 1], joint]) : ''),
    );
    parts.write('fur', fur);
    writeAttribute(cuff, 'd', `M${smoothRun(arm.cuff)}Z`);
    parts.write('shade', shadeOutline(contour, arm));
    parts.write(
      'rim',
      rounded(outer) +
        rounded(inner, innerWidth(ink)) +
        growingRibbon(arm.spur, spurWidth) +
        growingRibbon(arm.tuft, creaseWidth) +
        growingRibbon(arm.wedge, creaseWidth) +
        growingRibbon(arm.fold, foldWidth),
    );
    hand.draw(arm);
    hand.putBehind(smack > PAST_BLOCK || isWithin(RIGHT_BEHIND, act));
    return bentWrist(gripped.held, bend);
  };
}

export function createArms(art: Element) {
  return { drawLeft: createLeftArm(art), drawRight: createRightArm(art) };
}
