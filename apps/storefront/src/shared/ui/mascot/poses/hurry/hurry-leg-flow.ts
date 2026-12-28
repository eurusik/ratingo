import { rotateAround, type Vertex } from '@/shared/ui/mascot/engine/geometry';
import type { LegDrawing } from './hurry-leg-drawings';

function turned([x, y]: Vertex, degrees: number): Vertex {
  const point = { x, y };
  rotateAround(point, degrees, 0, 0);
  return [point.x, point.y];
}

function ankleOf({ foot }: LegDrawing): Vertex {
  const [back, front, top] = [foot[0], foot[9], foot[11]];
  return [(back[0] + front[0] + top[0]) / 3, (back[1] + front[1] + top[1]) / 3];
}

function flatten(drawing: LegDrawing): number[] {
  const [ankleX, ankleY] = ankleOf(drawing);
  const onFoot = ([x, y]: Vertex) => turned([x - ankleX, y - ankleY], -drawing.pitch);
  return [
    ankleX,
    ankleY,
    drawing.pitch,
    drawing.creaseWidth,
    drawing.soleLength,
    drawing.soleHeight,
    ...onFoot(drawing.sole),
    ...drawing.limb.flat(),
    ...drawing.foot.flatMap(onFoot),
    ...drawing.toes.flatMap(onFoot),
    ...drawing.instep.flatMap(onFoot),
    ...drawing.crease.flat(),
  ];
}

export function createFlow(drawings: readonly LegDrawing[]) {
  const count = drawings.length;
  const times = [...drawings.map(({ at }) => at), 1];
  const values = drawings.map(flatten);
  const slopes = values.map((current, index) => {
    const next = values[(index + 1) % count];
    return current.map((value, item) => (next[item] - value) / (times[index + 1] - times[index]));
  });
  const speeds = slopes.map((after, index) => {
    const before = slopes[(index + count - 1) % count];
    return after.map((slope, item) =>
      slope * before[item] <= 0 ? 0 : (2 * slope * before[item]) / (slope + before[item]),
    );
  });
  return (phase: number) => {
    const step = phase - Math.floor(phase);
    const index = times.findIndex((time) => time > step) - 1;
    const next = (index + 1) % count;
    const span = times[index + 1] - times[index];
    const t = (step - times[index]) / span;
    const rest = 1 - t;
    return values[index].map(
      (from, item) =>
        from * (1 + 2 * t) * rest * rest +
        values[next][item] * t * t * (3 - 2 * t) +
        speeds[index][item] * span * t * rest * rest -
        speeds[next][item] * span * t * t * rest,
    );
  };
}

export function unflatten(flat: number[], { limb, foot, toes, instep, crease }: LegDrawing) {
  const [ankleX, ankleY, pitch, creaseWidth, soleLength, soleHeight, soleX, soleY] = flat;
  let cursor = 8;
  const take = (points: readonly Vertex[]) =>
    points.map((): Vertex => [flat[cursor++], flat[cursor++]]);
  const onGround = (point: Vertex): Vertex => {
    const [x, y] = turned(point, pitch);
    return [ankleX + x, ankleY + y];
  };
  const [limbPoints, footPoints, toePoints, instepPoints, creasePoints] = [
    limb,
    foot,
    toes,
    instep,
    crease,
  ].map(take);
  return {
    pitch,
    creaseWidth,
    soleLength,
    soleHeight,
    sole: onGround([soleX, soleY]),
    limb: limbPoints,
    foot: footPoints.map(onGround),
    toes: toePoints.map(onGround),
    instep: instepPoints.map(onGround),
    crease: creasePoints,
  };
}
