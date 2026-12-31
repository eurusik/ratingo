import { API_BASE_URL, TMDB_IMAGE_BASE_URL, TVMAZE_IMAGE_PROXY_BASE_URL } from './env';

const ABSOLUTE_URL = /^https?:\/\//;
const TVMAZE_IMAGE_URL = /^https?:\/\/static\.tvmaze\.com\/uploads\/images\//;
const SIZE_SEGMENT = /(\/(?:tmdb|t\/p|media-images)\/)(?:w\d+|original)\//;
const TMDB_IMAGE_PATH = /\/(?:tmdb|t\/p)\/(?:w\d+|original)(\/[^/?#]+)$/;
const OWN_PATH_PREFIX = '/own/';
const OWN_IMAGE_BASE_URL = `${API_BASE_URL}/media-images`;
const OWN_IMAGE_FILE = /\/media-images\/(?:w\d+|original)\/([^/?#]+)$/;

export type TmdbPosterWidth = 'w92' | 'w154' | 'w185' | 'w342' | 'w500';
export type TmdbBackdropWidth = 'w300' | 'w780' | 'w1280' | 'w1920';
export type TmdbImageWidth = TmdbPosterWidth | TmdbBackdropWidth;

const URL_ORIGIN = /^https?:\/\/[^/]+/;

export const IMAGE_HOST_ORIGIN = TMDB_IMAGE_BASE_URL.match(URL_ORIGIN)?.[0];

function absoluteImageUrl(url: string): string {
  if (!TVMAZE_IMAGE_PROXY_BASE_URL) return url;
  return url.replace(TVMAZE_IMAGE_URL, TVMAZE_IMAGE_PROXY_BASE_URL);
}

export function tmdbPosterUrl(
  path: string | null | undefined,
  width: TmdbPosterWidth,
): string | undefined {
  if (!path) return undefined;
  if (ABSOLUTE_URL.test(path)) return absoluteImageUrl(path);
  return tmdbImageUrl(path, width);
}

export function isOwnImagePath(path: string): boolean {
  return path.startsWith(OWN_PATH_PREFIX);
}

export function tmdbImageUrl(path: string, width: TmdbImageWidth): string {
  if (isOwnImagePath(path)) {
    return `${OWN_IMAGE_BASE_URL}/${width}/${path.slice(OWN_PATH_PREFIX.length)}`;
  }
  return `${TMDB_IMAGE_BASE_URL}/${width}${path}`;
}

export function tmdbPathOf(url: string | null | undefined): string | undefined {
  const ownFile = url?.match(OWN_IMAGE_FILE)?.[1];
  return ownFile ? `${OWN_PATH_PREFIX}${ownFile}` : url?.match(TMDB_IMAGE_PATH)?.[1];
}

export type TmdbStillWidth = 'w300' | 'w780';

export function tmdbStillUrl(
  path: string | null | undefined,
  width: TmdbStillWidth = 'w300',
): string | undefined {
  if (!path) return undefined;
  if (ABSOLUTE_URL.test(path)) return absoluteImageUrl(path);
  return `${TMDB_IMAGE_BASE_URL}/${width}${path}`;
}

export function tmdbSrcSet(
  url: string | undefined,
  widths: readonly TmdbImageWidth[],
): string | undefined {
  if (!url || !SIZE_SEGMENT.test(url)) return undefined;
  return widths.map((width) => `${urlAtWidth(url, width)} ${pixelWidth(width)}w`).join(', ');
}

const LAUNCH_POSTER_WIDTH = 'w780';
const WIDE_BACKDROP_WIDTH = 'w1920';

export function launchPosterUrl(url: string | undefined): string | undefined {
  return url && urlAtWidth(url, LAUNCH_POSTER_WIDTH);
}

export function wideBackdropUrl(url: string): string {
  return urlAtWidth(url, WIDE_BACKDROP_WIDTH);
}

function urlAtWidth(url: string, width: TmdbImageWidth): string {
  return url.replace(SIZE_SEGMENT, (_, base: string) => `${base}${width}/`);
}

function pixelWidth(width: TmdbImageWidth): string {
  return width.slice(1);
}
