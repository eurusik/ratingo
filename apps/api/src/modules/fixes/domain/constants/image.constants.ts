export const ImageKind = { POSTER: 'poster', BACKDROP: 'backdrop' } as const;
export type ImageKindType = (typeof ImageKind)[keyof typeof ImageKind];

export const ImageOrigin = { TMDB: 'tmdb', UPLOAD: 'upload' } as const;

export const MAX_IMAGES_PER_LANGUAGE = 60;
export const MAX_IMAGES = 240;

export const OWN_IMAGE_SIZES: Readonly<Record<ImageKindType, readonly string[]>> = {
  [ImageKind.POSTER]: ['w92', 'w154', 'w185', 'w342', 'w500', 'w780', 'original'],
  [ImageKind.BACKDROP]: ['w300', 'w780', 'w1280', 'original'],
};
