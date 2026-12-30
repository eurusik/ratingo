import { checkShape, isFileProblem, isShapeProblem, problemOfFile } from './picture-file';

const MEGABYTE = 1024 * 1024;

function file(type: string, bytes = 10): File {
  const picture = new File(['x'], 'poster', { type });
  Object.defineProperty(picture, 'size', { value: bytes });
  return picture;
}

describe('a picture from the computer or the phone', () => {
  it.each(['image/jpeg', 'image/png', 'image/webp'])('takes %s up to 10 MB', (type) => {
    expect(problemOfFile(file(type, 10 * MEGABYTE))).toBeNull();
    expect(problemOfFile(file(type, 10 * MEGABYTE + 1))).toBe('file_too_large');
  });

  it.each(['image/heic', 'image/gif', 'image/svg+xml', 'application/pdf'])(
    'refuses %s by its format before its size',
    (type) => {
      expect(problemOfFile(file(type, 50 * MEGABYTE))).toBe('unsupported_format');
    },
  );

  it('lets the browser look at a file whose type the system does not know', () => {
    expect(problemOfFile(file(''))).toBeNull();
  });

  it.each([
    ['poster', 500, 750, false],
    ['poster', 1400, 2000, true],
    ['poster', 2000, 3000, false],
    ['backdrop', 1280, 720, false],
    ['backdrop', 1920, 1200, true],
  ] as const)('takes a %s of %d × %d', (kind, width, height, isCropped) => {
    expect(checkShape(kind, { width, height })).toEqual({ problem: null, isCropped });
  });

  it.each([
    ['poster', 499, 750, 'too_small'],
    ['poster', 500, 749, 'too_small'],
    ['poster', 1080, 1080, 'wrong_shape'],
    ['poster', 3840, 2160, 'wrong_shape'],
    ['backdrop', 1279, 720, 'too_small'],
    ['backdrop', 2000, 3000, 'wrong_shape'],
  ] as const)('refuses a %s of %d × %d', (kind, width, height, problem) => {
    expect(checkShape(kind, { width, height })).toEqual({ problem });
  });

  it('knows only the refusals that have a text', () => {
    expect(isFileProblem('not_image')).toBe(true);
    expect(isShapeProblem('wrong_shape')).toBe(true);
    expect(isFileProblem('something_new')).toBe(false);
    expect(isShapeProblem(undefined)).toBe(false);
  });
});
