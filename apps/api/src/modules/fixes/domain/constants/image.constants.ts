export const ImageKind = { POSTER: 'poster', BACKDROP: 'backdrop' } as const;
export type ImageKindType = (typeof ImageKind)[keyof typeof ImageKind];

export const ImageOrigin = { TMDB: 'tmdb', UPLOAD: 'upload' } as const;

export const NO_LANGUAGE = 'zxx';
export const SITE_LANGUAGE = 'uk';

export const MAX_IMAGES_PER_LANGUAGE = 60;
export const MAX_IMAGES = 240;
