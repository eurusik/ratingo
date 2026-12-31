import * as fc from 'fast-check';

import { OWN_IMAGE_SIZES } from '../constants/image.constants';

import { toOwnImageFile } from './own-image-file.policy';

const HEX = '0123456789abcdef'.repeat(2);
const POSTER = `p${HEX}.jpg`;
const BACKDROP = `b${HEX}.jpg`;

describe('toOwnImageFile', () => {
  it.each([
    ...OWN_IMAGE_SIZES.poster.map((size) => [size, POSTER]),
    ...OWN_IMAGE_SIZES.backdrop.map((size) => [size, BACKDROP]),
  ])('accepts %s of %s', (size, name) => {
    expect(toOwnImageFile(size, name)).toEqual({ size, name });
  });

  it.each([
    ['w1280', POSTER],
    ['w92', BACKDROP],
    ['w100', POSTER],
    ['', POSTER],
    ['w92', `x${HEX}.jpg`],
    ['w92', `p${HEX}.png`],
    ['w92', `p${HEX.toUpperCase()}.jpg`],
    ['w92', `p${HEX}.jpg\n`],
    ['w92', `p${HEX}0.jpg`],
    ['..', POSTER],
    ['w92', `../${POSTER}`],
  ])('refuses %p of %p', (size, name) => {
    expect(toOwnImageFile(size, name)).toBeNull();
  });

  it('never lets through anything that could leave the folder', () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), (size, name) => {
        const file = toOwnImageFile(size, name);
        return file === null || !/[/\\]|\.\./.test(file.size + file.name);
      }),
    );
  });
});
