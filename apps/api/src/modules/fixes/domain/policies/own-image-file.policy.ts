import {
  IMAGE_REQUIREMENTS,
  ImageKind,
  OWN_IMAGE_SIZES,
  SUBSTITUTE_SIZES,
  type ImageKindType,
} from '../constants/image.constants';
import type { OwnImageFile } from '../entities/own-image-file.entity';
import type { ImageRendition, ImageSize } from '../entities/uploaded-image.entity';

const OWN_PATH_PREFIX = '/own/';
const OWN_IMAGE_NAME = /^([pb])[0-9a-f]{32}\.jpg$/;
const LETTER_BY_KIND: Readonly<Record<ImageKindType, string>> = {
  [ImageKind.POSTER]: 'p',
  [ImageKind.BACKDROP]: 'b',
};

export function toOwnImageFile(size: string, name: string): OwnImageFile | null {
  const kind = findKind(name);
  return kind && OWN_IMAGE_SIZES[kind].includes(size) ? { size, name } : null;
}

export function toSubstituteFile({ size, name }: OwnImageFile): OwnImageFile | null {
  const substitute = SUBSTITUTE_SIZES.get(size);
  return substitute ? { size: substitute, name } : null;
}

export function toOwnImagePath(kind: ImageKindType, id: string): string {
  return `${OWN_PATH_PREFIX}${LETTER_BY_KIND[kind]}${id.replace(/-/g, '')}.jpg`;
}

export function isOwnImagePath(path: string): boolean {
  return path.startsWith(OWN_PATH_PREFIX) && findKind(toOwnImageName(path)) !== null;
}

export function listOwnImageFiles(path: string): OwnImageFile[] {
  const name = toOwnImageName(path);
  const kind = findKind(name);
  return kind ? OWN_IMAGE_SIZES[kind].map((size) => ({ size, name })) : [];
}

export function listRenditions(kind: ImageKindType): ImageRendition[] {
  return OWN_IMAGE_SIZES[kind].map((size) => ({
    size,
    maxWidth: size.startsWith('w') ? Number(size.slice(1)) : IMAGE_REQUIREMENTS[kind].maxWidth,
  }));
}

export function toStoredSize(kind: ImageKindType, { width, height }: ImageSize): ImageSize {
  const storedWidth = Math.min(width, IMAGE_REQUIREMENTS[kind].maxWidth);
  return { width: storedWidth, height: Math.round((height * storedWidth) / width) };
}

export function toOwnImageName(path: string): string {
  return path.slice(OWN_PATH_PREFIX.length);
}

function findKind(name: string): ImageKindType | null {
  const letter = OWN_IMAGE_NAME.exec(name)?.[1];
  return Object.values(ImageKind).find((kind) => LETTER_BY_KIND[kind] === letter) ?? null;
}
