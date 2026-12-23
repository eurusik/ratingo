import { Contour, createFlexProbes, parsePath } from './contour';
import type { Point } from './geometry';

type Key = 'lift' | 'slide';

const FLEX = { lift: { grain: 1, reach: [1] }, slide: { grain: 1, reach: [1] } };
const REST = { lift: 0, slide: 0 };
const LONG_SEGMENT = 1000;

const liftLeftSlideRight = {
  weigh: (x: number) => ({ isLeft: x < 50 }),
  bend: ({ lift, slide }: Record<Key, number>, { isLeft }: { isLeft: boolean }, point: Point) => {
    if (isLeft) point.y -= lift;
    else point.x += slide;
  },
};

function createPath(outline: string) {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', outline);
  return path;
}

function createContour(path: Element, skin = liftLeftSlideRight) {
  return new Contour(path, skin, createFlexProbes<Key>(FLEX, REST), LONG_SEGMENT);
}

describe('Contour', () => {
  it('moves only the points a part owns', () => {
    const path = createPath('M0 0L100 0');
    const contour = createContour(path);

    contour.draw({ lift: 10, slide: 0 });
    expect(path.getAttribute('d')).toBe('M0 -10 L100 0 ');
    contour.draw({ lift: 10, slide: 5 });
    expect(path.getAttribute('d')).toBe('M0 -10 L105 0 ');
  });

  it('does not touch the drawing when nothing it depends on has changed', () => {
    const path = createPath('M0 0L10 0');
    const contour = createContour(path);
    contour.draw(REST);
    const setAttribute = jest.spyOn(path, 'setAttribute');

    contour.draw({ lift: 0, slide: 7 });

    expect(setAttribute).not.toHaveBeenCalled();
  });
});

describe('parsePath', () => {
  it('splits long lines and closes an open outline', () => {
    const names = parsePath('M0 0L100 0L100 100Z', 50).map(([name]) => name);

    expect(names).toEqual(['M', 'L', 'L', 'L', 'L', 'L', 'L', 'L', 'Z']);
  });
});
