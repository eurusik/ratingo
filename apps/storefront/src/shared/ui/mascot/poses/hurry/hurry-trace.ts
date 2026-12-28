import type { Vertex } from '@/shared/ui/mascot/engine/geometry';

export function trace(points: string): Vertex[] {
  return points.split(', ').map((point) => {
    const [x, y] = point.split(' ').map(Number);
    return [x, y];
  });
}
