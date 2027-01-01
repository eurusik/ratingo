import { type IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { type MovieStatus } from '@/common/enums/movie-status.enum';
import { ImageMapper } from '@/common/mappers/image.mapper';
import { type MovieDetails } from '@/modules/catalog/domain/repositories/movie.repository.interface';
import { type GenreInfo, type RecentRater } from '@/modules/catalog/domain/types/common.types';
import { type TitleExtras } from '@/modules/catalog/domain/types/title-extras.types';
import { CreditsMapper } from '@/modules/catalog/infrastructure/mappers/credits.mapper';
import {
  MediaWatchOffersMapper,
  type WatchOfferRow,
} from '@/modules/catalog/infrastructure/mappers/media-watch-offers.mapper';
import { extractPrimaryTrailer } from '@/modules/catalog/infrastructure/queries/shared/primary-trailer.mapper';
import { type TitleCreditsSummary } from '@/modules/catalog/infrastructure/queries/shared/title-credits-summary.query';

/**
 * Raw row type from movie details query.
 * Explicit types for all 36 fields to ensure type safety.
 */
export interface MovieDetailsQueryRow {
  // Core media item fields
  id: string;
  tmdbId: number;
  title: string;
  originalTitle: string | null;
  originalLanguage: string | null;
  englishTitle: string | null;
  slug: string;
  overview: string | null;
  posterPath: string | null;
  ingestionStatus: string;
  backdropPath: string | null;
  rating: number | null;
  voteCount: number | null;
  releaseDate: Date | null;
  videos: unknown;
  credits: unknown;
  watchProvidersRaw: unknown;

  // External ratings
  ratingImdb: number | null;
  voteCountImdb: number | null;
  ratingTrakt: number | null;
  voteCountTrakt: number | null;
  ratingMetacritic: number | null;
  ratingRottenTomatoes: number | null;
  ratingRottenTomatoesAudience: number | null;

  // Movie-specific fields
  runtime: number | null;
  budget: number | null;
  revenue: number | null;
  status: string | null;
  theatricalReleaseDate: Date | null;
  digitalReleaseDate: Date | null;

  // Stats
  ratingoScore: number | null;
  qualityScore: number | null;
  popularityScore: number | null;
  watchersCount: number | null;
  totalWatchers: number | null;
  communityAverageRating: number | null;
  communityRatingCount: number | null;
}

/**
 * Maps external ratings from raw row to structured ExternalRatings object.
 */
export function mapExternalRatings(row: MovieDetailsQueryRow) {
  return {
    tmdb: row.rating != null ? { rating: row.rating, voteCount: row.voteCount } : null,
    imdb: row.ratingImdb ? { rating: row.ratingImdb, voteCount: row.voteCountImdb } : null,
    trakt: row.ratingTrakt ? { rating: row.ratingTrakt, voteCount: row.voteCountTrakt } : null,
    metacritic: row.ratingMetacritic != null ? { rating: row.ratingMetacritic } : null,
    rottenTomatoes: row.ratingRottenTomatoes != null ? { rating: row.ratingRottenTomatoes } : null,
    rottenTomatoesAudience:
      row.ratingRottenTomatoesAudience != null
        ? { rating: row.ratingRottenTomatoesAudience }
        : null,
  };
}

/**
 * Maps Ratingo stats from raw row to structured RatingoStats object.
 */
export function mapRatingoStats(row: MovieDetailsQueryRow, recentRaters: RecentRater[]) {
  return {
    ratingoScore: row.ratingoScore,
    qualityScore: row.qualityScore,
    popularityScore: row.popularityScore,
    liveWatchers: row.watchersCount,
    totalWatchers: row.totalWatchers,
    communityAverageRating: row.communityAverageRating,
    communityRatingCount: row.communityRatingCount,
    recentRaters,
  };
}

/**
 * Maps raw database row to MovieDetails domain object.
 *
 * @param row - Raw query result row
 * @param genres - Genre info from GenreQuery
 * @param watchOffers - Watch offers from WatchOffersQuery
 * @returns MovieDetails domain object
 */
export function mapMovieDetails(
  row: MovieDetailsQueryRow,
  genres: GenreInfo[],
  watchOffers: WatchOfferRow[],
  recentRaters: RecentRater[],
  creditsSummary: TitleCreditsSummary,
): Omit<MovieDetails, keyof TitleExtras> {
  const videos = row.videos as MovieDetails['videos'];
  return {
    id: row.id,
    tmdbId: row.tmdbId,
    title: row.title,
    originalTitle: row.originalTitle,
    originalLanguage: row.originalLanguage,
    englishTitle: row.englishTitle,
    slug: row.slug,
    overview: row.overview,
    ingestionStatus: row.ingestionStatus as IngestionStatus,
    poster: ImageMapper.toPoster(row.posterPath),
    backdrop: ImageMapper.toBackdrop(row.backdropPath),
    releaseDate: row.releaseDate ?? row.theatricalReleaseDate ?? null,
    videos,
    primaryTrailer: extractPrimaryTrailer(videos),
    credits: CreditsMapper.toDto(
      row.credits as Parameters<typeof CreditsMapper.toDto>[0],
      creditsSummary.people,
    ),
    castCount: creditsSummary.castCount,
    availability: MediaWatchOffersMapper.toAvailability(
      watchOffers,
      row.watchProvidersRaw as Parameters<typeof MediaWatchOffersMapper.toAvailability>[1],
    ),

    runtime: row.runtime ?? null,
    budget: row.budget ?? null,
    revenue: row.revenue ?? null,
    status: row.status ? (row.status as MovieStatus) : null,
    theatricalReleaseDate: row.theatricalReleaseDate ?? null,
    digitalReleaseDate: row.digitalReleaseDate ?? null,

    stats: mapRatingoStats(row, recentRaters),
    externalRatings: mapExternalRatings(row),

    genres,
  };
}
