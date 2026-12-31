export const ImageKind = { POSTER: 'poster', BACKDROP: 'backdrop' } as const;
export type ImageKindType = (typeof ImageKind)[keyof typeof ImageKind];

export const ImageOrigin = { TMDB: 'tmdb', UPLOAD: 'upload' } as const;
export type ImageOriginType = (typeof ImageOrigin)[keyof typeof ImageOrigin];

export const ImageFormat = {
  JPEG: 'jpeg',
  PNG: 'png',
  WEBP: 'webp',
  HEIC: 'heic',
  AVIF: 'avif',
  GIF: 'gif',
  TIFF: 'tiff',
} as const;
export type ImageFormatType = (typeof ImageFormat)[keyof typeof ImageFormat];

export const MAX_IMAGE_FILE_BYTES = 10 * 1024 * 1024;
export const UNUSED_IMAGE_LIFETIME_MS = 24 * 60 * 60 * 1000;

export const MAX_IMAGES_PER_LANGUAGE = 60;
export const MAX_IMAGES = 240;

export interface ImageRequirements {
  minWidth: number;
  minHeight: number;
  maxWidth: number;
}

export const IMAGE_REQUIREMENTS: Readonly<Record<ImageKindType, ImageRequirements>> = {
  [ImageKind.POSTER]: { minWidth: 500, minHeight: 750, maxWidth: 2000 },
  [ImageKind.BACKDROP]: { minWidth: 1280, minHeight: 720, maxWidth: 3840 },
};

export const OWN_IMAGE_SIZES: Readonly<Record<ImageKindType, readonly string[]>> = {
  [ImageKind.POSTER]: ['w92', 'w154', 'w185', 'w342', 'w500', 'w780', 'original'],
  [ImageKind.BACKDROP]: ['w300', 'w780', 'w1280', 'w1920', 'original'],
};

export const SUBSTITUTE_SIZES: ReadonlyMap<string, string> = new Map([['w1920', 'original']]);
