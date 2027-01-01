import { type IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { type MovieStatus } from '@/common/enums/movie-status.enum';

import type { MovieReleaseDateKindType } from '../constants/movie-release.constants';
import type {
  ImageData,
  VideoData,
  CreditsData,
  AvailabilityData,
  GenreInfo,
  RatingoStats,
  ExternalRatings,
} from '../types/common.types';
import type {
  WithTotal,
  TrendingQueryResult,
  CatalogSort,
  SortOrder,
  VoteSource,
  ListContext,
  ScoreFilterOptions,
} from '../types/query.types';
import { type TitleExtras } from '../types/title-extras.types';
import { type DatabaseTransaction } from '../types/transaction.type';

// Re-export query types for convenience
export type { WithTotal, TrendingQueryResult } from '../types/query.types';

/**
 * Release info for movies (theatrical/digital releases by region).
 */
export interface ReleaseInfo {
  country: string;
  type: number;
  date: string;
  certification?: string;
}

/**
 * Movie with media item data for catalog queries.
 */
export interface MovieWithMedia {
  id: string;
  mediaItemId: string;
  tmdbId: number;
  title: string;
  slug: string;
  overview: string | null;
  ingestionStatus: IngestionStatus;
  poster: ImageData | null;
  backdrop: ImageData | null;
  popularity: number;
  releaseDate: Date | null;
  videos: VideoData[] | null;

  stats: RatingoStats;
  externalRatings: ExternalRatings;

  theatricalReleaseDate: Date | null;
  digitalReleaseDate: Date | null;
  runtime: number | null;

  genres: GenreInfo[];
}

/**
 * Trending movie item extends base list item with derived flags.
 */
export type TrendingMovieItem = MovieWithMedia & {
  isNew: boolean;
  isClassic: boolean;
};

/**
 * Shared query options for movie list endpoints.
 */
export interface MovieListQueryOptions extends ScoreFilterOptions {
  limit?: number;
  offset?: number;
  /** Number of days to look back (default: 30) */
  daysBack?: number;
  /** Sort order (default: popularity) */
  sort?: CatalogSort;
  order?: SortOrder;
  genres?: string[];
  voteSource?: VoteSource;
  minVotes?: number;
  year?: number;
  yearFrom?: number;
  yearTo?: number;
  /** List context for freshness filtering (default: catalog) */
  context?: ListContext;
}

interface MovieReleaseLabel {
  releaseDateKind: MovieReleaseDateKindType;
  releaseCountry: string | null;
}

export type UpcomingMovie = MovieWithMedia &
  MovieReleaseLabel & {
    effectiveReleaseDate: Date;
  };

export interface ReleaseDateRange {
  from: Date;
  toExclusive: Date;
}

export interface UpcomingMoviesQueryOptions extends ReleaseDateRange {
  limit: number;
  offset: number;
}

export interface CalendarMovie extends MovieReleaseLabel {
  mediaItemId: string;
  tmdbId: number;
  slug: string;
  title: string;
  poster: ImageData | null;
  backdrop: ImageData | null;
  releaseDate: Date;
  popularity: number;
  isSavedForLater: boolean;
  isReminderSet: boolean;
}

export interface CalendarMoviesOptions {
  viewerId?: string;
  personalized?: boolean;
  perDayLimit?: number;
}

export interface CalendarMovieReleases {
  movies: CalendarMovie[];
  movieCountByDay: ReadonlyMap<string, number>;
}

/**
 * Movie details - full information for detail page.
 */
export interface MovieDetails extends TitleExtras {
  id: string;
  tmdbId: number;
  title: string;
  originalTitle: string | null;
  originalLanguage: string | null;
  englishTitle: string | null;
  slug: string;
  overview: string | null;
  ingestionStatus: IngestionStatus;
  poster: ImageData | null;
  backdrop: ImageData | null;
  releaseDate: Date | null;
  theatricalReleaseDate: Date | null;
  digitalReleaseDate: Date | null;
  videos: VideoData[] | null;
  primaryTrailer: VideoData | null;
  credits: CreditsData | null;
  castCount: number;
  availability: AvailabilityData | null;

  runtime: number | null;
  budget: number | null;
  revenue: number | null;
  status: MovieStatus | null;

  stats: RatingoStats;
  externalRatings: ExternalRatings;
  genres: GenreInfo[];
}

/**
 * Abstract interface for Movie-specific storage operations.
 */
export interface IMovieRepository {
  /**
   * Finds movies currently in theaters (isNowPlaying = true).
   */
  findNowPlaying(options?: MovieListQueryOptions): Promise<WithTotal<MovieWithMedia>>;

  /**
   * Finds movies recently released in theaters.
   */
  findNewReleases(options?: MovieListQueryOptions): Promise<WithTotal<MovieWithMedia>>;

  /**
   * Finds movies recently released on digital platforms.
   */
  findNewOnDigital(options?: MovieListQueryOptions): Promise<WithTotal<MovieWithMedia>>;

  /**
   * Finds trending movies sorted by popularity and rating.
   */
  findTrending(options?: MovieListQueryOptions): Promise<TrendingQueryResult<TrendingMovieItem>>;

  /**
   * Finds popular movies (historically popular, no freshness gate).
   */
  findPopular(options?: MovieListQueryOptions): Promise<TrendingQueryResult<TrendingMovieItem>>;

  findUpcoming(options: UpcomingMoviesQueryOptions): Promise<WithTotal<UpcomingMovie>>;

  findReleasesByDateRange(
    range: ReleaseDateRange,
    options?: CalendarMoviesOptions,
  ): Promise<CalendarMovieReleases>;

  /**
   * Sets isNowPlaying flag for movies.
   */
  setNowPlaying(tmdbIds: number[]): Promise<void>;

  /**
   * Updates release dates for a movie.
   */
  updateReleaseDates(
    mediaItemId: string,
    data: {
      theatricalReleaseDate?: Date | null;
      digitalReleaseDate?: Date | null;
      releases?: ReleaseInfo[];
    },
  ): Promise<void>;

  /**
   * Upserts movie details transactionally.
   */
  upsertDetails(
    tx: DatabaseTransaction,
    mediaId: string,
    details: {
      runtime?: number | null;
      budget?: number | null;
      revenue?: number | null;
      status?: string | null;
      theatricalReleaseDate?: Date | null;
      digitalReleaseDate?: Date | null;
      releases?: ReleaseInfo[];
    },
  ): Promise<void>;

  /**
   * Finds full movie details by slug.
   */
  findBySlug(slug: string): Promise<MovieDetails | null>;
}

/**
 * Injection token for the Movie repository.
 */
export const MOVIE_REPOSITORY = Symbol('MOVIE_REPOSITORY');
