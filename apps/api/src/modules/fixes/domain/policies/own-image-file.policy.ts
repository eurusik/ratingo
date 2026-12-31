import { ImageKind, OWN_IMAGE_SIZES, type ImageKindType } from '../constants/image.constants';
import type { OwnImageFile } from '../entities/own-image-file.entity';

const OWN_IMAGE_NAME = /^([pb])[0-9a-f]{32}\.jpg$/;
const KIND_BY_LETTER: Readonly<Record<string, ImageKindType>> = {
  p: ImageKind.POSTER,
  b: ImageKind.BACKDROP,
};

export function toOwnImageFile(size: string, name: string): OwnImageFile | null {
  const letter = OWN_IMAGE_NAME.exec(name)?.[1];
  if (!letter) return null;
  return OWN_IMAGE_SIZES[KIND_BY_LETTER[letter]].includes(size) ? { size, name } : null;
}
