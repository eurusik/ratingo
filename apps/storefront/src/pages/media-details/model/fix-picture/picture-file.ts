import type { ImageKind } from '@/shared/api';

export const PICTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const MAX_FILE_BYTES = 10 * 1024 * 1024;

const CROPPABLE_SHARE = 0.1;

const NOTICEABLE_SHARE = 0.01;

export interface PictureSize {
  width: number;
  height: number;
}

export const SMALLEST_PICTURE: Record<ImageKind, PictureSize> = {
  poster: { width: 500, height: 750 },
  backdrop: { width: 1280, height: 720 },
};

const FILE_PROBLEMS = ['unsupported_format', 'file_too_large', 'not_image'] as const;
const SHAPE_PROBLEMS = ['too_small', 'wrong_shape'] as const;

export type FileProblem = (typeof FILE_PROBLEMS)[number];
export type ShapeProblem = (typeof SHAPE_PROBLEMS)[number];

export function isFileProblem(problem: unknown): problem is FileProblem {
  return FILE_PROBLEMS.some((known) => known === problem);
}

export function isShapeProblem(problem: unknown): problem is ShapeProblem {
  return SHAPE_PROBLEMS.some((known) => known === problem);
}

export function problemOfFile({ type, size }: File): FileProblem | null {
  if (type && !PICTURE_TYPES.includes(type)) return 'unsupported_format';
  return size > MAX_FILE_BYTES ? 'file_too_large' : null;
}

type ShapeCheck = { problem: ShapeProblem } | { problem: null; isCropped: boolean };

export function checkShape(kind: ImageKind, { width, height }: PictureSize): ShapeCheck {
  const smallest = SMALLEST_PICTURE[kind];
  if (width < smallest.width || height < smallest.height) return { problem: 'too_small' };
  const difference = width / height / (smallest.width / smallest.height);
  if (Math.abs(difference - 1) > CROPPABLE_SHARE) return { problem: 'wrong_shape' };
  const keptShare = Math.min(difference, 1 / difference);
  return { problem: null, isCropped: 1 - keptShare > NOTICEABLE_SHARE };
}

export async function measurePicture(url: string): Promise<PictureSize | null> {
  const picture = new Image();
  picture.src = url;
  try {
    await picture.decode();
  } catch {
    return null;
  }
  return { width: picture.naturalWidth, height: picture.naturalHeight };
}
