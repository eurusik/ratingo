import { type TitleStill } from '@/modules/shared/contracts';

import { TMDB_NO_LANGUAGE } from '../constants/image-language.constants';
import { type TmdbImage } from '../types/tmdb-api.types';

export const MAX_TITLE_STILLS = 240;
export const MIN_STILL_WIDTH = 1280;

function isWorthShowing({ iso_639_1, width }: TmdbImage): boolean {
  return (iso_639_1 === null || iso_639_1 === TMDB_NO_LANGUAGE) && width >= MIN_STILL_WIDTH;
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
