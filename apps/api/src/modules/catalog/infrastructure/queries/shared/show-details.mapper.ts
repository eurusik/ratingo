import { type IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { type ShowStatus } from '@/common/enums/show-status.enum';
import { ImageMapper } from '@/common/mappers/image.mapper';
import {
  type ShowDetails,
  type SeasonInfo,
} from '@/modules/catalog/domain/repositories/show.repository.interface';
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
 * Raw row type from show details query.
 * Explicit types for all 35 fields to ensure type safety.
 */
export interface ShowDetailsQueryRow {
  // Core media item fields (16)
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
  videos: unknown;
  credits: unknown;
  watchProvidersRaw: unknown;
  rating: number | null;
  voteCount: number | null;
  releaseDate: Date | null;
  lastSyncedAt: Date | null;

  // External ratings (7)
  ratingImdb: number | null;
  voteCountImdb: number | null;
  ratingTrakt: number | null;
  voteCountTrakt: number | null;
  ratingMetacritic: number | null;
  ratingRottenTomatoes: number | null;
  ratingRottenTomatoesAudience: number | null;

  // Show-specific fields (6)
  totalSeasons: number | null;
  totalEpisodes: number | null;
  status: string | null;
  lastAirDate: Date | null;
  nextAirDate: Date | null;
  showId: string;

  // Stats (7)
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
function mapExternalRatings(row: ShowDetailsQueryRow) {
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
function mapRatingoStats(row: ShowDetailsQueryRow, recentRaters: RecentRater[]) {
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
 * Maps raw database row to ShowDetails domain object.
 *
 * @param row - Raw query result row
 * @param genres - Genre info from GenreQuery
 * @param seasons - Season info with episodes from fetchSeasons
 * @param watchOffers - Watch offers from WatchOffersQuery
 * @returns ShowDetails domain object
 */
export function mapShowDetails(
  row: ShowDetailsQueryRow,
  genres: GenreInfo[],
  seasons: SeasonInfo[],
  watchOffers: WatchOfferRow[],
  recentRaters: RecentRater[],
  creditsSummary: TitleCreditsSummary,
): Omit<ShowDetails, keyof TitleExtras> {
  const videos = row.videos as ShowDetails['videos'];
  return {
    id: row.id,
    showId: row.showId,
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
    releaseDate: row.releaseDate,
    lastSyncedAt: row.lastSyncedAt,

    totalSeasons: row.totalSeasons,
    totalEpisodes: row.totalEpisodes,
    status: row.status as ShowStatus | null,
    lastAirDate: row.lastAirDate,
    nextAirDate: row.nextAirDate,

    stats: mapRatingoStats(row, recentRaters),
    externalRatings: mapExternalRatings(row),

    genres,
    seasons,
  };
}
