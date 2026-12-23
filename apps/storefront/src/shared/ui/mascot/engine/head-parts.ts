import type { Point } from './geometry';
import type { Params } from './move';
import type { Layer } from './pose';
import { findParts, setShown, writeAttribute } from './svg-part';

interface FaceMotion<Key extends string> {
  pivot: Point;
  lift: (params: Params<Key>) => number;
  nod?: (params: Params<Key>) => number;
}

export function createFace<Key extends string>(
  face: Element,
  { pivot, lift, nod }: FaceMotion<Key>,
): Layer<Key | 'head'> {
  return {
    draw(params) {
      const turn = `rotate(${params.head.toFixed(2)} ${pivot.x} ${pivot.y})`;
      const nodding = nod ? ` translate(0 ${nod(params).toFixed(1)})` : '';
      writeAttribute(
        face,
        'transform',
        `translate(0 ${lift(params).toFixed(1)}) ${turn}${nodding}`,
      );
    },
  };
}

interface MouthShape {
  shutBelow: number;
  outline: (open: number) => string;
  tongueY: (open: number) => number;
}

export function createMouth<Key extends string>(
  mouth: Element,
  key: Key,
  { shutBelow, outline, tongueY }: MouthShape,
): Layer<Key> {
  const holes = findParts(mouth, 'hole');
  const tongue = mouth.querySelector('ellipse');
  return {
    draw(params) {
      const open = params[key];
      const isOpen = open > shutBelow;
      setShown(mouth, isOpen);
      if (!isOpen) return;
      const shape = outline(open);
      for (const hole of holes) writeAttribute(hole, 'd', shape);
      tongue?.setAttribute('cy', tongueY(open).toFixed(1));
    },
  };
}
