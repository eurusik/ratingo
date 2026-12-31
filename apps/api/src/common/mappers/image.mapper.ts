import type { ImageData } from '../types';

const TMDB_BASE_URL = process.env.IMAGE_PROXY_BASE_URL || 'https://image.tmdb.org/t/p';
const OWN_IMAGE_BASE_URL = process.env.OWN_IMAGE_BASE_URL || '/api/media-images';
const OWN_PATH_PREFIX = '/own/';

type ImageSizes = Record<Exclude<keyof ImageData, 'original'>, string>;

const POSTER_SIZES: ImageSizes = { thumb: 'w154', small: 'w342', medium: 'w500', large: 'w780' };
const BACKDROP_SIZES: ImageSizes = { thumb: 'w300', small: 'w300', medium: 'w780', large: 'w1280' };
const PROFILE_SIZES: ImageSizes = { thumb: 'w45', small: 'w185', medium: 'w185', large: 'h632' };

const toImageUrl = (path: string, size: string): string =>
  path.startsWith(OWN_PATH_PREFIX)
    ? `${OWN_IMAGE_BASE_URL}/${size}/${path.slice(OWN_PATH_PREFIX.length)}`
    : `${TMDB_BASE_URL}/${size}${path}`;

const toImageData = (path: string, sizes: ImageSizes): ImageData => ({
  thumb: toImageUrl(path, sizes.thumb),
  small: toImageUrl(path, sizes.small),
  medium: toImageUrl(path, sizes.medium),
  large: toImageUrl(path, sizes.large),
  original: toImageUrl(path, 'original'),
});

/**
 * Maps image paths of TMDB and of our own store to full URLs with multiple sizes.
 * Shared utility for all modules working with title images.
 */
export class ImageMapper {
  static toPoster(path: string): ImageData;
  static toPoster(path: string | null): ImageData | null;
  static toPoster(path: string | null): ImageData | null {
    return path ? toImageData(path, POSTER_SIZES) : null;
  }

  static toProfile(path: string | null): ImageData | null {
    return path ? toImageData(path, PROFILE_SIZES) : null;
  }

  static toBackdrop(path: string): ImageData;
  static toBackdrop(path: string | null): ImageData | null;
  static toBackdrop(path: string | null): ImageData | null {
    return path ? toImageData(path, BACKDROP_SIZES) : null;
  }
}
