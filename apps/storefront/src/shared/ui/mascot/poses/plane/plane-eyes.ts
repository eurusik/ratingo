import { placePupil, type Glance } from '@/shared/ui/mascot/engine/eye-parts';
import { ramp } from '@/shared/ui/mascot/engine/geometry';
import { HeavyLidEye, type HeavyLidShape } from '@/shared/ui/mascot/engine/heavy-lid-eye';
import { findParts, writeNumber } from '@/shared/ui/mascot/engine/svg-part';

const EYE_LINES = { growth: 0.1, lineWidth: 21, shutWidth: 25 };

const EYES: readonly HeavyLidShape[] = [
  {
    ...EYE_LINES,
    open: [
      [1252, 914],
      [1330, 878],
      [1415, 842],
      [1508, 838],
    ],
    low: [
      [1252, 914],
      [1265, 1055],
      [1540, 1025],
      [1508, 838],
    ],
    shut: [
      [1260, 925],
      [1315, 1000],
      [1445, 990],
      [1512, 870],
    ],
    crease: [
      [1508, 838],
      [1510, 800],
      [1470, 784],
    ],
    creaseCorner: 3,
    pupil: { cx: 1480, cy: 880, rx: 47, ry: 54 },
    facing: { cx: 1390, cy: 905 },
  },
  {
    ...EYE_LINES,
    open: [
      [1664, 794],
      [1740, 755],
      [1810, 726],
      [1885, 718],
    ],
    low: [
      [1664, 794],
      [1690, 935],
      [1935, 905],
      [1885, 718],
    ],
    shut: [
      [1668, 808],
      [1705, 875],
      [1840, 868],
      [1890, 752],
    ],
    crease: [
      [1664, 794],
      [1650, 730],
      [1696, 694],
    ],
    creaseCorner: 0,
    pupil: { cx: 1845, cy: 770, rx: 49, ry: 57 },
    facing: { cx: 1770, cy: 795 },
  },
];

const SHINES = [
  { dx: 14, dy: -19, rx: 8, ry: 12.5 },
  { dx: 14, dy: -21, rx: 9.5, ry: 14.5 },
];

function drawShine(shine: Element, index: number, glance: Glance, blink: number): void {
  const { pupil, facing = pupil } = EYES[index];
  const { dx, dy, rx, ry } = SHINES[index];
  const { cx, cy } = placePupil(pupil, facing, glance, 1);
  const size = 1 - ramp(0.25, 0.5, blink);
  writeNumber(shine, 'cx', cx + dx);
  writeNumber(shine, 'cy', cy + dy);
  writeNumber(shine, 'rx', rx * size);
  writeNumber(shine, 'ry', ry * size);
}

export function createEyes(face: Element): (glance: Glance, blink: number) => void {
  const eyes = findParts(face, 'eye').map((eye, index) => new HeavyLidEye(eye, EYES[index]));
  const shines = findParts(face, 'shine');

  return (glance, blink) => {
    for (const eye of eyes) eye.draw({ ...glance, blink, frown: 0 });
    shines.forEach((shine, index) => drawShine(shine, index, glance, blink));
  };
}
