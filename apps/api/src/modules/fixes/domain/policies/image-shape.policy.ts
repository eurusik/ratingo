import { IMAGE_REQUIREMENTS, type ImageKindType } from '../constants/image.constants';
import type { ImageArea, ImageSize } from '../entities/uploaded-image.entity';
import { FixValueProblem, type FixValueProblemType } from '../errors/fix.errors';

const CROPPABLE_SHARE = 0.1;
const NOTICEABLE_SHARE = 0.01;

export type ShapeDecision =
  { problem: FixValueProblemType } | { problem: null; area: ImageArea; isCropped: boolean };

export function decideImageShape(kind: ImageKindType, image: ImageSize): ShapeDecision {
  const { minWidth, minHeight } = IMAGE_REQUIREMENTS[kind];
  if (isSmaller(image, { width: minWidth, height: minHeight })) {
    return { problem: FixValueProblem.TOO_SMALL };
  }
  const expectedRatio = minWidth / minHeight;
  const ratio = image.width / image.height;
  if (Math.abs(ratio / expectedRatio - 1) > CROPPABLE_SHARE) {
    return { problem: FixValueProblem.WRONG_SHAPE };
  }
  const kept: ImageSize =
    ratio > expectedRatio
      ? { width: Math.round(image.height * expectedRatio), height: image.height }
      : { width: image.width, height: Math.round(image.width / expectedRatio) };
  return {
    problem: null,
    area: {
      ...kept,
      left: Math.floor((image.width - kept.width) / 2),
      top: Math.floor((image.height - kept.height) / 2),
    },
    isCropped: 1 - (kept.width * kept.height) / (image.width * image.height) > NOTICEABLE_SHARE,
  };
}

function isSmaller(image: ImageSize, least: ImageSize): boolean {
  return image.width < least.width || image.height < least.height;
}
