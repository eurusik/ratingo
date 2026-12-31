import * as fc from 'fast-check';

import { ImageKind, OWN_IMAGE_SIZES } from '../constants/image.constants';

import {
  isOwnImagePath,
  listOwnImageFiles,
  listRenditions,
  toOwnImageFile,
  toOwnImagePath,
  toStoredSize,
  toSubstituteFile,
} from './own-image-file.policy';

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

describe('toSubstituteFile', () => {
  it('gives the largest file for the size that older uploads do not have', () => {
    expect(toSubstituteFile({ size: 'w1920', name: BACKDROP })).toEqual({
      size: 'original',
      name: BACKDROP,
    });
  });

  it.each(['w300', 'w780', 'w1280', 'original'])('gives nothing for %s', (size) => {
    expect(toSubstituteFile({ size, name: BACKDROP })).toBeNull();
  });
});

describe('the path of an uploaded picture', () => {
  const ID = '550e8400-e29b-41d4-a716-446655440000';

  it.each([
    [ImageKind.POSTER, '/own/p550e8400e29b41d4a716446655440000.jpg'],
    [ImageKind.BACKDROP, '/own/b550e8400e29b41d4a716446655440000.jpg'],
  ])('leads to the files of a %s', (kind, path) => {
    expect(toOwnImagePath(kind, ID)).toBe(path);
    expect(isOwnImagePath(path)).toBe(true);
    const files = listOwnImageFiles(path);
    expect(files.map(({ size }) => size)).toEqual(OWN_IMAGE_SIZES[kind]);
    for (const { size, name } of files) expect(toOwnImageFile(size, name)).toEqual({ size, name });
  });

  it.each(['/uk.jpg', '', `/${POSTER}`, `/own/${POSTER}/x`, '/own/../secret', `/OWN/${POSTER}`])(
    'is not %p',
    (path) => {
      expect(isOwnImagePath(path)).toBe(false);
    },
  );
});

describe('sizes of an uploaded picture', () => {
  it('go up to the largest one we keep', () => {
    const widthsOf = (kind: 'poster' | 'backdrop'): [size: string, maxWidth: number][] =>
      listRenditions(kind).map(({ size, maxWidth }) => [size, maxWidth]);

    expect(widthsOf(ImageKind.POSTER)).toContainEqual(['w92', 92]);
    expect(widthsOf(ImageKind.POSTER)).toContainEqual(['original', 2000]);
    expect(widthsOf(ImageKind.BACKDROP)).toContainEqual(['original', 3840]);
  });

  it('describe what is kept, not what was sent', () => {
    expect(toStoredSize(ImageKind.POSTER, { width: 4000, height: 6000 })).toEqual({
      width: 2000,
      height: 3000,
    });
    expect(toStoredSize(ImageKind.POSTER, { width: 500, height: 750 })).toEqual({
      width: 500,
      height: 750,
    });
  });
});
