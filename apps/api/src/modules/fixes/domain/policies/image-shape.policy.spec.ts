import * as fc from 'fast-check';

import { IMAGE_REQUIREMENTS, ImageKind } from '../constants/image.constants';

import { decideImageShape } from './image-shape.policy';

const { POSTER, BACKDROP } = ImageKind;

describe('image shape', () => {
  it.each([
    [POSTER, 500, 750],
    [POSTER, 2000, 3000],
    [BACKDROP, 1280, 720],
    [BACKDROP, 3840, 2160],
  ])('keeps a whole %s of %i x %i', (kind, width, height) => {
    expect(decideImageShape(kind, { width, height })).toEqual({
      problem: null,
      area: { left: 0, top: 0, width, height },
      isCropped: false,
    });
  });

  it.each([
    [POSTER, 499, 750],
    [POSTER, 500, 749],
    [BACKDROP, 1279, 720],
    [BACKDROP, 1280, 719],
  ])('refuses a small %s of %i x %i', (kind, width, height) => {
    expect(decideImageShape(kind, { width, height })).toEqual({ problem: 'too_small' });
  });

  it.each([
    [POSTER, 1000, 1000],
    [POSTER, 1000, 2000],
    [BACKDROP, 1280, 1920],
    [BACKDROP, 3000, 1000],
  ])('refuses a %s of another shape: %i x %i', (kind, width, height) => {
    expect(decideImageShape(kind, { width, height })).toEqual({ problem: 'wrong_shape' });
  });

  it('cuts the same from both sides of a slightly wide poster', () => {
    expect(decideImageShape(POSTER, { width: 1080, height: 1500 })).toEqual({
      problem: null,
      area: { left: 40, top: 0, width: 1000, height: 1500 },
      isCropped: true,
    });
  });

  it('cuts the same from above and below of a slightly tall backdrop', () => {
    expect(decideImageShape(BACKDROP, { width: 1920, height: 1160 })).toEqual({
      problem: null,
      area: { left: 0, top: 40, width: 1920, height: 1080 },
      isCropped: true,
    });
  });

  it('does not mention a cut of a few pixels', () => {
    expect(decideImageShape(POSTER, { width: 1001, height: 1500 })).toMatchObject({
      area: { width: 1000, height: 1500 },
      isCropped: false,
    });
  });

  it('always cuts inside the picture and gets the shape of the kind', () => {
    const side = fc.integer({ min: 1, max: 12_000 });
    fc.assert(
      fc.property(fc.constantFrom(POSTER, BACKDROP), side, side, (kind, width, height) => {
        const decision = decideImageShape(kind, { width, height });
        if (decision.problem !== null) return;
        const { area } = decision;
        expect(area.left).toBeGreaterThanOrEqual(0);
        expect(area.top).toBeGreaterThanOrEqual(0);
        expect(area.left + area.width).toBeLessThanOrEqual(width);
        expect(area.top + area.height).toBeLessThanOrEqual(height);
        const { minWidth, minHeight } = IMAGE_REQUIREMENTS[kind];
        expect(area.width / area.height).toBeCloseTo(minWidth / minHeight, 2);
        expect(area.width).toBeGreaterThanOrEqual(minWidth - 1);
        expect(area.height).toBeGreaterThanOrEqual(minHeight - 1);
      }),
      { numRuns: 1000 },
    );
  });
});
