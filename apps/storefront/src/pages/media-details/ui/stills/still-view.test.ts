import fc from 'fast-check';
import {
  RESTING_VIEW,
  cropOver,
  curtainOpacityAt,
  keepInside,
  pinchView,
  pulledView,
  settledView,
  tapZoomView,
  toTransform,
  viewBetween,
  viewOver,
  type Point,
  type Size,
  type StillView,
} from './still-view';

const coordinate = fc.integer({ min: -3000, max: 3000 });
const point: fc.Arbitrary<Point> = fc.record({ x: coordinate, y: coordinate });
const size: fc.Arbitrary<Size> = fc.record({
  width: fc.integer({ min: 1, max: 3000 }),
  height: fc.integer({ min: 1, max: 3000 }),
});
const view: fc.Arbitrary<StillView> = fc.record({
  scale: fc.double({ min: 0.7, max: 4, noNaN: true }),
  x: coordinate,
  y: coordinate,
});

const contentPointUnder = (at: Point, { scale, x, y }: StillView): Point => ({
  x: (at.x - x) / scale,
  y: (at.y - y) / scale,
});

describe('still view', () => {
  it('never leaves a gap between the edge of a zoomed still and the screen', () => {
    fc.assert(
      fc.property(view, size, size, (moved, picture, stage) => {
        const kept = keepInside(moved, picture, stage);
        const reachX = Math.max(0, (picture.width * moved.scale - stage.width) / 2);
        const reachY = Math.max(0, (picture.height * moved.scale - stage.height) / 2);
        expect(Math.abs(kept.x)).toBeLessThanOrEqual(reachX);
        expect(Math.abs(kept.y)).toBeLessThanOrEqual(reachY);
        expect(keepInside(kept, picture, stage)).toEqual(kept);
      }),
    );
  });

  it('keeps the same point of the still under the fingers while they pinch', () => {
    fc.assert(
      fc.property(
        view,
        fc.double({ min: 0.1, max: 10, noNaN: true }),
        point,
        point,
        (start, stretch, from, to) => {
          const pinched = pinchView(start, stretch, from, to);
          const before = contentPointUnder(from, start);
          const after = contentPointUnder(to, pinched);
          expect(after.x).toBeCloseTo(before.x, 3);
          expect(after.y).toBeCloseTo(before.y, 3);
          expect(pinched.scale).toBeGreaterThanOrEqual(0.7);
          expect(pinched.scale).toBeLessThanOrEqual(4);
        },
      ),
    );
  });

  it('zooms in around a double tap and zooms out with the next one', () => {
    const zoomed = tapZoomView(RESTING_VIEW, { x: 100, y: -40 });
    expect(zoomed).toEqual({ scale: 2.5, x: -150, y: 60 });
    expect(tapZoomView(zoomed, { x: 5, y: 5 })).toBe(RESTING_VIEW);
  });

  it('returns to rest when it is released smaller than the screen', () => {
    const picture = { width: 390, height: 219 };
    const stage = { width: 390, height: 844 };
    expect(settledView({ scale: 0.8, x: 40, y: 12 }, picture, stage)).toBe(RESTING_VIEW);
    expect(settledView({ scale: 2, x: 900, y: 50 }, picture, stage)).toEqual({
      scale: 2,
      x: 195,
      y: 0,
    });
  });

  it('shrinks and clears the curtain the further it is pulled, but never past the limits', () => {
    fc.assert(
      fc.property(point, (travel) => {
        const pulled = pulledView(travel);
        expect(pulled.y).toBeGreaterThanOrEqual(0);
        expect(pulled.scale).toBeGreaterThanOrEqual(0.85 - Number.EPSILON);
        expect(pulled.scale).toBeLessThanOrEqual(1);
        expect(curtainOpacityAt(pulled)).toBeGreaterThanOrEqual(0);
        expect(curtainOpacityAt(pulled)).toBeLessThanOrEqual(1);
      }),
    );
  });

  it('moves between two views from the first to the second', () => {
    const from = { scale: 1, x: 0, y: 0 };
    const to = { scale: 3, x: 90, y: -30 };
    expect(viewBetween(from, to, 0)).toEqual(from);
    expect(viewBetween(from, to, 1)).toEqual(to);
    expect(viewBetween(from, to, 0.5)).toEqual({ scale: 2, x: 45, y: -15 });
  });

  it('places the still exactly over its thumbnail', () => {
    const over = viewOver(
      { x: 16, y: 500, width: 280, height: 157.5 },
      { width: 560, height: 315 },
      { x: 0, y: 0, width: 560, height: 800 },
    );
    expect(over).toEqual({ scale: 0.5, x: -124, y: 178.75 });
    expect(toTransform(over)).toBe('translate3d(-124px, 178.75px, 0) scale(0.5)');
  });

  it('crops a taller still to its thumbnail and leaves a still of the same shape whole', () => {
    const target = { x: 0, y: 0, width: 280, height: 157.5 };
    const stage = { x: 0, y: 0, width: 560, height: 800 };
    const tall = { width: 560, height: 420 };
    const wide = { width: 560, height: 315 };
    expect(cropOver(target, tall, viewOver(target, tall, stage))).toEqual({ x: 0, y: 52.5 });
    expect(cropOver(target, wide, viewOver(target, wide, stage))).toEqual({ x: 0, y: 0 });
  });
});
