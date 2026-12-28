import { formatVertex, type Vertex } from '@/shared/ui/mascot/engine/geometry';

type Curve = readonly [from: Vertex, leaving: Vertex, arriving: Vertex, to: Vertex];

const SAMPLES_PER_CURVE = 10;

function smoothCurves(points: readonly Vertex[]): Curve[] {
  const at = (index: number) => points[(index + points.length) % points.length];
  return points.map((point, index) => {
    const before = at(index - 1);
    const next = at(index + 1);
    const after = at(index + 2);
    const reach = Math.hypot(next[0] - point[0], next[1] - point[1]) / 3;
    const pull = (from: Vertex, to: Vertex): Vertex => {
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
      return [((to[0] - from[0]) / length) * reach, ((to[1] - from[1]) / length) * reach];
    };
    const leaving = pull(before, next);
    const arriving = pull(point, after);
    return [
      point,
      [point[0] + leaving[0], point[1] + leaving[1]],
      [next[0] - arriving[0], next[1] - arriving[1]],
      next,
    ];
  });
}

export function closeSmoothly(points: readonly Vertex[]): string {
  const curves = smoothCurves(points).map(([, ...rest]) => `C${rest.map(formatVertex).join(' ')}`);
  return `M${formatVertex(points[0])}${curves.join('')}Z`;
}

export function traceSmoothly(points: readonly Vertex[]): Vertex[] {
  return smoothCurves(points).flatMap((curve) =>
    Array.from({ length: SAMPLES_PER_CURVE }, (_, index): Vertex => {
      const t = index / SAMPLES_PER_CURVE;
      const rest = 1 - t;
      const shares = [rest ** 3, 3 * rest * rest * t, 3 * rest * t * t, t ** 3];
      const along = (axis: 0 | 1) =>
        curve.reduce((sum, vertex, corner) => sum + vertex[axis] * shares[corner], 0);
      return [along(0), along(1)];
    }),
  );
}

export function drawTaper([tip, middle, end]: readonly Vertex[], width: number): string {
  const length = Math.hypot(end[0] - tip[0], end[1] - tip[1]) || 1;
  const sideX = ((end[1] - tip[1]) / length) * width;
  const sideY = (-(end[0] - tip[0]) / length) * width;
  const pullX = 2 * middle[0] - (tip[0] + end[0]) / 2;
  const pullY = 2 * middle[1] - (tip[1] + end[1]) / 2;
  return [
    `M${formatVertex(tip)}`,
    `Q${formatVertex([pullX + sideX / 2, pullY + sideY / 2])}`,
    ` ${formatVertex([end[0] + sideX / 2, end[1] + sideY / 2])}`,
    `L${formatVertex([end[0] - sideX / 2, end[1] - sideY / 2])}`,
    `Q${formatVertex([pullX - sideX / 2, pullY - sideY / 2])} ${formatVertex(tip)}Z`,
  ].join('');
}
