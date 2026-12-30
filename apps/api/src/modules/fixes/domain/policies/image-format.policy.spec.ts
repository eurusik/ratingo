import * as fc from 'fast-check';

import { ImageFormat } from '../constants/image.constants';

import { isAcceptedFormat, sniffImageFormat } from './image-format.policy';

const REST = '\0'.repeat(8);
const bytes = (text: string): Buffer => Buffer.from(text, 'latin1');

describe('image format', () => {
  it.each([
    ['\xff\xd8\xff\xe0' + REST, ImageFormat.JPEG, true],
    ['\x89PNG\r\n\x1a\n' + REST, ImageFormat.PNG, true],
    ['RIFF\x10\0\0\0WEBPVP8 ', ImageFormat.WEBP, true],
    ['\0\0\0\x18ftypheic' + REST, ImageFormat.HEIC, false],
    ['\0\0\0\x18ftypmif1' + REST, ImageFormat.HEIC, false],
    ['\0\0\0\x1cftypavif' + REST, ImageFormat.AVIF, false],
    ['GIF89a' + REST, ImageFormat.GIF, false],
    ['II*\0' + REST, ImageFormat.TIFF, false],
    ['MM\0*' + REST, ImageFormat.TIFF, false],
  ])('knows a file by its first bytes: %j', (head, format, isAccepted) => {
    expect(sniffImageFormat(bytes(head))).toBe(format);
    expect(isAcceptedFormat(format)).toBe(isAccepted);
  });

  it.each([
    ['nothing', ''],
    ['a text', 'just some words'],
    ['a page', '<html><script>'],
    ['an SVG', '<svg xmlns="http://www.w3.org/2000/svg">'],
    ['a sound', 'RIFF\x10\0\0\0WAVEfmt '],
    ['a video', '\0\0\0\x18ftypisom' + REST],
    ['a cut signature', '\x89PN'],
  ])('does not take %s for a picture', (_, head) => {
    expect(sniffImageFormat(bytes(head))).toBeNull();
    expect(isAcceptedFormat(null)).toBe(false);
  });

  it('never fails, whatever the file is', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 40 }), (file) => {
        const format = sniffImageFormat(file);
        expect(format === null || Object.values(ImageFormat).includes(format)).toBe(true);
      }),
    );
  });
});
