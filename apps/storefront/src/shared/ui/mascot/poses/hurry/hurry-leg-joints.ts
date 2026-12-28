import {
  clamp,
  formatVertex,
  mixVertex,
  ramp,
  type Vertex,
} from '@/shared/ui/mascot/engine/geometry';
import { BODY_EDGE } from './hurry-body-edge';
import { traceSmoothly } from './hurry-leg-outline';

interface Crossing {
  point: Vertex;
  leftOnLine: Vertex[];
  leftOnEdge: { before: Vertex[]; after: Vertex[] };
}

const LINE_WIDTH = 22;

const LINE_INSET = 3;

const INSTEP_LENGTH = { hidden: 45, full: 80 };

const BACK_ROUNDING = 130;

const FRONT_ROUNDING = 70;

const CREASE_BEND = 0.5;

const FOLD_FROM = 0.6;

const FURTHEST_PULL = 1.3;

const INSTEP_BEND = 0.45;

const TANGENT_REACH = 26;

const RADIUS_SHARES = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];

const ANKLE_FRONT = 6;

const ANKLE_BACK = 7;

function crossingShare(a: Vertex, b: Vertex, c: Vertex, d: Vertex): number | undefined {
  const [abX, abY, cdX, cdY] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]];
  const turn = abX * cdY - abY * cdX;
  if (!turn) return undefined;
  const alongAb = ((c[0] - a[0]) * cdY - (c[1] - a[1]) * cdX) / turn;
  const alongCd = ((c[0] - a[0]) * abY - (c[1] - a[1]) * abX) / turn;
  return alongAb >= 0 && alongAb < 1 && alongCd >= 0 && alongCd < 1 ? alongAb : undefined;
}

function firstCrossing(line: readonly Vertex[], edge: readonly Vertex[]): Crossing | undefined {
  for (let step = 1; step < line.length; step += 1) {
    for (let part = 1; part < edge.length; part += 1) {
      const share = crossingShare(line[step - 1], line[step], edge[part - 1], edge[part]);
      if (share === undefined) continue;
      return {
        point: mixVertex(line[step - 1], line[step], share),
        leftOnLine: line.slice(0, step).reverse(),
        leftOnEdge: { before: edge.slice(0, part).reverse(), after: edge.slice(part) },
      };
    }
  }
  return undefined;
}

function meetingPoint(a: Vertex, towardsA: Vertex, b: Vertex, towardsB: Vertex) {
  const [aX, aY] = [towardsA[0] - a[0], towardsA[1] - a[1]];
  const [bX, bY] = [towardsB[0] - b[0], towardsB[1] - b[1]];
  const turn = aX * bY - aY * bX;
  if (!turn) return undefined;
  const alongA = ((b[0] - a[0]) * bY - (b[1] - a[1]) * bX) / turn;
  const alongB = ((b[0] - a[0]) * aY - (b[1] - a[1]) * aX) / turn;
  return alongA > 0 && alongA < FURTHEST_PULL && alongB > 0
    ? ([a[0] + aX * alongA, a[1] + aY * alongA] as const)
    : undefined;
}

function pointAlong(from: Vertex, path: readonly Vertex[], distance: number): Vertex {
  let [pen, left] = [from, distance];
  for (const next of path) {
    const length = Math.hypot(next[0] - pen[0], next[1] - pen[1]);
    if (length >= left) return mixVertex(pen, next, left / length);
    left -= length;
    pen = next;
  }
  return pen;
}

function drawFillet(corner: Vertex, onEdge: Vertex, onLeg: Vertex, pull: Vertex): string {
  const inside: Vertex = [
    corner[0] * 2 - (onEdge[0] + onLeg[0]) / 2,
    corner[1] * 2 - (onEdge[1] + onLeg[1]) / 2,
  ];
  const turn =
    (onEdge[0] - corner[0]) * (onLeg[1] - corner[1]) -
    (onEdge[1] - corner[1]) * (onLeg[0] - corner[0]);
  const [from, to] = turn > 0 ? [onEdge, onLeg] : [onLeg, onEdge];
  return `M${formatVertex(inside)}L${formatVertex(from)}Q${formatVertex(pull)} ${formatVertex(to)}Z`;
}

function furthestOut(
  from: Vertex,
  corner: Vertex,
  path: readonly Vertex[],
  outside: 1 | -1,
): number {
  const [aheadX, aheadY] = [corner[0] - from[0], corner[1] - from[1]];
  const turnTo = ([x, y]: Vertex) => {
    const [toX, toY] = [x - from[0], y - from[1]];
    return outside * Math.atan2(aheadX * toY - aheadY * toX, aheadX * toX + aheadY * toY);
  };
  return path.reduce(
    (best, vertex, index) => (turnTo(vertex) > turnTo(path[best]) ? index : best),
    0,
  );
}

function continueLine(
  from: Vertex,
  back: Vertex,
  tip: Vertex,
  { bend, outside, width }: { bend: number; outside: 1 | -1; width: number },
): string {
  if (width <= 0) return '';
  const length = Math.hypot(from[0] - back[0], from[1] - back[1]) || 1;
  const ahead: Vertex = [(from[0] - back[0]) / length, (from[1] - back[1]) / length];
  const reach = Math.hypot(tip[0] - from[0], tip[1] - from[1]) * bend;
  const pull: Vertex = [from[0] + ahead[0] * reach, from[1] + ahead[1] * reach];
  const aside = ([x, y]: Vertex, distance: number) =>
    formatVertex([x - ahead[1] * distance * outside, y + ahead[0] * distance * outside]);
  const far = LINE_INSET + width;
  return [
    `M${aside(from, LINE_INSET)}`,
    `Q${aside(pull, LINE_INSET)} ${formatVertex(tip)}`,
    `Q${aside(pull, far)} ${aside(from, far)}`,
    `L${aside(back, LINE_INSET + LINE_WIDTH / 2)}Z`,
  ].join('');
}

function splitLimb(limb: readonly Vertex[]) {
  const outline = traceSmoothly(limb);
  const perPoint = outline.length / limb.length;
  return {
    front: outline.slice(perPoint, ANKLE_FRONT * perPoint + 1).reverse(),
    back: [...outline.slice(ANKLE_BACK * perPoint), outline[0]],
  };
}

export function drawHip(limb: readonly Vertex[], bob: number, creaseTip: Vertex, crease: number) {
  const edge = BODY_EDGE.map(([x, y]): Vertex => [x, y - bob]);
  const { front, back } = splitLimb(limb);
  const [groin, rump] = [firstCrossing(front, edge), firstCrossing(back, edge)];
  const round = (joint: Crossing, side: 'before' | 'after', radius: number) => {
    const onEdge = pointAlong(joint.point, joint.leftOnEdge[side], radius);
    const reachable = RADIUS_SHARES.map((share) =>
      pointAlong(joint.point, joint.leftOnLine, radius * share),
    );
    const outside = side === 'before' ? 1 : -1;
    const furthest = furthestOut(onEdge, joint.point, reachable, outside);
    const onLeg = reachable[furthest];
    const beforeLeg = reachable[furthest - 1] ?? joint.point;
    return drawFillet(
      joint.point,
      onEdge,
      onLeg,
      meetingPoint(onEdge, joint.point, onLeg, beforeLeg) ?? joint.point,
    );
  };
  const foldShown = clamp((crease - FOLD_FROM) / (1 - FOLD_FROM));
  return {
    fillets: [
      rump ? round(rump, 'before', BACK_ROUNDING) : '',
      groin && crease < FOLD_FROM
        ? round(groin, 'after', FRONT_ROUNDING * (1 - crease / FOLD_FROM))
        : '',
    ].join(''),
    crease: groin
      ? continueLine(
          groin.point,
          pointAlong(groin.point, groin.leftOnLine, TANGENT_REACH),
          mixVertex(groin.point, creaseTip, foldShown),
          { bend: CREASE_BEND, outside: 1, width: LINE_WIDTH * foldShown },
        )
      : '',
  };
}

export function drawInstep(limb: readonly Vertex[], foot: readonly Vertex[], tip: Vertex): string {
  const { front } = splitLimb(limb);
  const outline = traceSmoothly(foot);
  const shin = [...front].reverse();
  const joint = firstCrossing(shin, [...outline, outline[0]]);
  if (!joint) return '';
  const { point, leftOnLine } = joint;
  const length = Math.hypot(tip[0] - point[0], tip[1] - point[1]);
  return continueLine(point, pointAlong(point, leftOnLine, TANGENT_REACH), tip, {
    bend: INSTEP_BEND,
    outside: -1,
    width: LINE_WIDTH * ramp(INSTEP_LENGTH.hidden, INSTEP_LENGTH.full, length),
  });
}
