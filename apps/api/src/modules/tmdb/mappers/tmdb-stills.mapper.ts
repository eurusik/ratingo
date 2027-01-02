import { type TitleStill } from '@/modules/shared/contracts';

import { TMDB_NO_LANGUAGE } from '../constants/image-language.constants';
import { type TmdbImage } from '../types/tmdb-api.types';

export const MAX_TITLE_STILLS = 100;
const MAX_TITLED_BACKDROPS = 80;
const MAX_POSTERS = 60;
export const MIN_STILL_WIDTH = 1280;

export interface TmdbPromoArt {
  titledBackdrops: string[];
  posters: string[];
}

function hasNoText({ iso_639_1 }: TmdbImage): boolean {
  return iso_639_1 === null || iso_639_1 === TMDB_NO_LANGUAGE;
}

function isWorthShowing(image: TmdbImage): boolean {
  return hasNoText(image) && image.width >= MIN_STILL_WIDTH;
}

function byVotesThenPath(a: TmdbImage, b: TmdbImage): number {
  return b.vote_average - a.vote_average || (a.file_path < b.file_path ? -1 : 1);
}

export function toTitleStills(backdrops: readonly TmdbImage[]): TitleStill[] {
  const byPath = new Map(backdrops.filter(isWorthShowing).map((image) => [image.file_path, image]));
  return [...byPath.values()]
    .sort(byVotesThenPath)
    .slice(0, MAX_TITLE_STILLS)
    .map(({ file_path, width, height }) => ({ path: file_path, width, height, episode: null }));
}

export function toPromoArt(
  backdrops: readonly TmdbImage[],
  posters: readonly TmdbImage[],
): TmdbPromoArt {
  return {
    titledBackdrops: toBestPaths(
      backdrops.filter((image) => !hasNoText(image)),
      MAX_TITLED_BACKDROPS,
    ),
    posters: toBestPaths(posters, MAX_POSTERS),
  };
}

function toBestPaths(images: readonly TmdbImage[], limit: number): string[] {
  const paths = [...images].sort(byVotesThenPath).map(({ file_path }) => file_path);
  return [...new Set(paths)].slice(0, limit);
}
