import { formatVertex, mixVertex, ramp, type Vertex } from '@/shared/ui/mascot/engine/geometry';

export const HALF_LINE = 12.5;

const FULL_WIDTH_LENGTH = 70;

export function mixLine(from: readonly Vertex[], to: readonly Vertex[], t: number): Vertex[] {
  return from.map((point, index) => mixVertex(point, to[index], t));
}

export function smoothRun(points: readonly Vertex[]): string {
  const last = points.length - 1;
  const curves = points
    .slice(1, last)
    .map(
      (point, index) =>
        `Q${formatVertex(point)} ${formatVertex(mixVertex(point, points[index + 2], 0.5))}`,
    );
  return `${formatVertex(points[0])}${curves.join('')}L${formatVertex(points[last])}`;
}

export function normalsOf(line: readonly Vertex[], reach = 1): Vertex[] {
  return line.map((_, index) => {
    const [fromX, fromY] = line[Math.max(0, index - reach)];
    const [toX, toY] = line[Math.min(line.length - 1, index + reach)];
    const length = Math.hypot(toX - fromX, toY - fromY) || 1;
    return [-(toY - fromY) / length, (toX - fromX) / length];
  });
}

export function pushed(
  line: readonly Vertex[],
  normals: readonly Vertex[],
  by: (index: number) => number,
): Vertex[] {
  return line.map(([x, y], index): Vertex => [
    x + normals[index][0] * by(index),
    y + normals[index][1] * by(index),
  ]);
}

export function ribbon(line: readonly Vertex[], widthAt: (share: number) => number): string {
  const normals = normalsOf(line);
  const width = (index: number) => HALF_LINE * widthAt(index / (line.length - 1));
  const left = pushed(line, normals, width);
  const right = pushed(line, normals, (index) => -width(index)).reverse();
  const cap = width(line.length - 1).toFixed(1);
  return `M${smoothRun(left)}A${cap} ${cap} 0 0 0 ${smoothRun(right)}Z`;
}

function lengthOf(line: readonly Vertex[]): number {
  return line
    .slice(1)
    .reduce((sum, [x, y], index) => sum + Math.hypot(x - line[index][0], y - line[index][1]), 0);
}

export function growingRibbon(line: readonly Vertex[], widthAt: (share: number) => number): string {
  const grown = ramp(0, FULL_WIDTH_LENGTH, lengthOf(line));
  return ribbon(line, (share) => grown * widthAt(share));
}
