/**
 * TMDB API Response Types
 *
 * Type definitions for TMDB API responses to avoid 'any' types in mappers.
 * These are partial types - only fields we actually use are defined.
 */

import { type NormalizedEpisode } from '@/modules/shared/contracts';

/**
 * Production country object from TMDB API
 */
interface TmdbProductionCountry {
  iso_3166_1: string; // ISO 3166-1 alpha-2 country code
  name: string;
}

/**
 * Genre object from TMDB API
 */
interface TmdbGenre {
  id: number;
  name: string;
}

/**
 * Video object from TMDB API
 */
export interface TmdbVideo {
  key: string;
  name: string;
  site: string;
  type: string;
  official: boolean;
  iso_639_1: string; // Language code
  iso_3166_1: string; // Country code
  published_at: string;
}

/**
 * Cast member from TMDB API
 */
export interface TmdbCastMember {
  id: number;
  name: string;
  original_name?: string;
  character?: string;
  profile_path: string | null;
  order?: number;
  roles?: Array<{ character: string; episode_count?: number }>; // For TV shows (aggregate_credits)
  total_episode_count?: number;
}

/**
 * Crew member from TMDB API
 */
export interface TmdbCrewMember {
  id: number;
  name: string;
  original_name?: string;
  job: string;
  department?: string;
  profile_path: string | null;
}

export interface TmdbAggregateCrewMember {
  id: number;
  name: string;
  original_name?: string;
  department?: string;
  profile_path: string | null;
  total_episode_count?: number;
  jobs?: Array<{ job: string; episode_count?: number }>;
}

/**
 * Credits object from TMDB API
 */
interface TmdbCredits {
  cast?: TmdbCastMember[];
  crew?: TmdbCrewMember[];
}

/**
 * Watch provider object from TMDB API
 */
export interface TmdbWatchProvider {
  provider_id: number;
  provider_name: string;
  logo_path: string | null;
  display_priority?: number;
}

/**
 * Watch provider region data from TMDB API
 */
interface TmdbWatchProviderRegion {
  link?: string;
  flatrate?: TmdbWatchProvider[];
  rent?: TmdbWatchProvider[];
  buy?: TmdbWatchProvider[];
  ads?: TmdbWatchProvider[];
  free?: TmdbWatchProvider[];
}

/**
 * Release date object from TMDB API
 */
interface TmdbReleaseDate {
  type: number; // 1=Premiere, 2=Theatrical (limited), 3=Theatrical, 4=Digital, 5=Physical, 6=TV
  release_date: string;
  certification?: string;
}

/**
 * Release dates by country from TMDB API
 */
interface TmdbReleaseDatesCountry {
  iso_3166_1: string;
  release_dates?: TmdbReleaseDate[];
}

/**
 * Season object from TMDB API
 */
export interface TmdbSeason {
  id: number;
  season_number: number;
  name: string;
  overview: string | null;
  poster_path: string | null;
  air_date: string | null;
  episode_count: number;
}

/**
 * Creator object from TMDB API (TV shows)
 */
export interface TmdbCreator {
  id: number;
  name: string;
  profile_path: string | null;
}

interface TmdbTranslation {
  iso_639_1: string;
  iso_3166_1: string;
  data?: { title?: string; name?: string };
}

export interface TmdbTranslations {
  translations?: TmdbTranslation[];
}

export interface TmdbImage {
  file_path: string;
  iso_639_1: string | null;
  width: number;
  height: number;
  vote_average: number;
}

export interface TmdbImagesResponse {
  posters?: TmdbImage[];
  backdrops?: TmdbImage[];
}

/**
 * Alternative title entry from TMDB API
 */
export interface TmdbAlternativeTitle {
  iso_3166_1: string;
  title?: string;
  type: string;
}

/**
 * External IDs from TMDB API
 */
interface TmdbExternalIds {
  imdb_id?: string | null;
  tvdb_id?: number | null;
  freebase_id?: string | null;
}

/**
 * Base TMDB API response (common fields for movies and TV shows)
 */
interface TmdbBaseResponse {
  id: number;
  adult: boolean;
  backdrop_path: string | null;
  poster_path: string | null;
  overview: string;
  tagline?: string | null;
  original_language: string; // ISO 639-1 code
  popularity: number;
  vote_average: number;
  vote_count: number;
  genres?: TmdbGenre[];
  videos?: {
    results: TmdbVideo[];
  };
  credits?: TmdbCredits;
  aggregate_credits?: TmdbCredits; // For TV shows
  external_ids?: TmdbExternalIds;
  'watch/providers'?: {
    results: Partial<Record<string, TmdbWatchProviderRegion>>;
  };
  alternative_titles?: {
    titles?: TmdbAlternativeTitle[]; // Movies
    results?: TmdbAlternativeTitle[]; // TV Shows
  };
  images?: TmdbImagesResponse;
}

/**
 * TMDB Movie API response
 */
export interface TmdbMovieResponse extends TmdbBaseResponse {
  title: string;
  original_title: string;
  release_date: string | null;
  runtime: number | null;
  budget: number;
  revenue: number;
  status: string;
  imdb_id?: string | null;
  production_countries?: TmdbProductionCountry[];
  release_dates?: {
    results: TmdbReleaseDatesCountry[];
  };
}

/**
 * TMDB TV Show API response
 */
export interface TmdbShowResponse extends TmdbBaseResponse {
  name: string;
  original_name: string;
  first_air_date: string | null;
  last_air_date: string | null;
  number_of_seasons: number;
  number_of_episodes: number;
  status: string;
  origin_country?: string[]; // Array of ISO 3166-1 alpha-2 codes
  created_by?: TmdbCreator[];
  seasons?: TmdbSeason[];
  content_ratings?: {
    results: { iso_3166_1: string; rating?: string }[];
  };
}

/**
 * Episode object from TMDB season detail endpoint
 */
interface TmdbEpisode {
  id: number;
  episode_number: number;
  name: string;
  overview: string | null;
  air_date: string | null;
  runtime: number | null;
  still_path: string | null;
  vote_average: number;
}

/**
 * TMDB season detail response (/tv/{id}/season/{num})
 */
export interface TmdbSeasonDetailResponse {
  id: number;
  season_number: number;
  episodes: TmdbEpisode[];
}

/**
 * Union type for TMDB API responses
 */
export type TmdbMediaResponse = TmdbMovieResponse | TmdbShowResponse;

export interface SeasonsEpisodesResult {
  episodesBySeason: Map<number, NormalizedEpisode[]>;
  failedSeasons: number[];
  listedSeasons: number[];
}

export type TmdbSeasonsBatchResponse = {
  seasons?: { season_number: number }[];
} & Record<`season/${number}`, TmdbSeasonDetailResponse | undefined>;

export interface TmdbChangedIdsResponse {
  results?: { id: number }[];
  page?: number;
  total_pages?: number;
}

export interface TmdbChangeItem {
  time?: string;
  value?: unknown;
}

export interface TmdbChangesResponse {
  changes?: { key: string; items?: TmdbChangeItem[] }[];
}

export interface ChangedShowIdsPage {
  tmdbIds: number[];
  totalPages: number;
}

export interface SeasonChange {
  seasonNumber: number;
  changedAt: Date;
}
