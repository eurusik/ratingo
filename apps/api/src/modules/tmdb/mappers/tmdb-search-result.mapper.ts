import { MediaType } from '@/common/enums/media-type.enum';

export interface TmdbSearchItem {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
}

export interface TmdbSearchResult {
  externalIds: { tmdbId: number };
  type: MediaType;
  title: string;
  originalTitle: string | null;
  releaseDate: string | null;
  posterPath: string | null;
  rating: number;
  voteCount: number;
  popularity: number;
}

export function isTitleSearchItem(item: TmdbSearchItem): boolean {
  return item.media_type === 'movie' || item.media_type === 'tv';
}

export function toTmdbSearchResult(item: TmdbSearchItem): TmdbSearchResult {
  return {
    externalIds: { tmdbId: item.id },
    type: item.media_type === 'movie' ? MediaType.MOVIE : MediaType.SHOW,
    title: item.title || item.name || '',
    originalTitle: item.original_title || item.original_name || null,
    releaseDate: item.release_date || item.first_air_date || null,
    posterPath: item.poster_path || null,
    rating: item.vote_average ?? 0,
    voteCount: item.vote_count ?? 0,
    popularity: item.popularity ?? 0,
  };
}
