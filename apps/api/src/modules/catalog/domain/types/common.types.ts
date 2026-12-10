/**
 * Common domain types for catalog module.
 * These types are domain-specific and don't depend on presentation or infrastructure layers.
 */

import { type AvailabilityRegion } from '@/common/constants/region.constants';
import {
  type VideoSiteEnum,
  type VideoTypeEnum,
  type VideoLanguageEnum,
} from '@/common/enums/video.enum';

/**
 * Genre information for media items.
 */
export interface GenreInfo {
  id: string;
  name: string;
  slug: string;
}

/**
 * External rating with optional vote count.
 */
interface ExternalRating {
  rating: number;
  voteCount?: number | null;
}

/**
 * External ratings from various sources.
 */
export interface ExternalRatings {
  tmdb: ExternalRating | null;
  imdb: ExternalRating | null;
  trakt: ExternalRating | null;
  metacritic: { rating: number } | null;
  /** Rotten Tomatoes critics score (Tomatometer, 0-100). */
  rottenTomatoes: { rating: number } | null;
  /** Rotten Tomatoes audience score (Popcornmeter, 0-100). */
  rottenTomatoesAudience: { rating: number } | null;
}

/**
 * A user who recently rated a media item (public profile only).
 */
export interface RecentRater {
  userId: string;
  username: string;
  avatarUrl: string | null;
}

/**
 * Ratingo stats for media items.
 */
export interface RatingoStats {
  ratingoScore: number | null;
  qualityScore: number | null;
  popularityScore: number | null;
  liveWatchers: number | null;
  totalWatchers: number | null;
  communityAverageRating: number | null;
  communityRatingCount: number | null;
  recentRaters?: RecentRater[];
}

/**
 * Image data with multiple sizes for media items.
 */
export interface ImageData {
  thumb: string;
  small: string;
  medium: string;
  large: string;
  original: string;
}

/**
 * Video/trailer data for media items.
 */
export interface VideoData {
  key: string;
  name: string;
  site: VideoSiteEnum;
  type: VideoTypeEnum;
  official: boolean;
  language: VideoLanguageEnum;
  country: string;
}

/**
 * Cast member data.
 */
export interface CastMember {
  personId: string;
  slug: string | null;
  tmdbId: number;
  name: string;
  character: string;
  profilePath: string | null;
  order: number;
  isStub: boolean;
}

/**
 * Crew member data.
 */
export interface CrewMember {
  personId: string;
  slug: string | null;
  tmdbId: number;
  name: string;
  job: string;
  department: string;
  profilePath: string | null;
  isStub: boolean;
}

/**
 * Credits data for media items.
 */
export interface CreditsData {
  cast: CastMember[];
  crew: CrewMember[];
}

/**
 * Watch provider data.
 */
export interface WatchProvider {
  /** Canonical provider ID (string) from provider_registry */
  id: string;
  /**
   * Numeric provider ID for UI compatibility.
   * @deprecated Use `id` for new code. This is a hash of canonical ID for backward compatibility.
   */
  providerId: number;
  name: string;
  logo?: ImageData | null;
  displayPriority?: number;
}

/**
 * Hint for UI when normalized providers are unavailable.
 * - svod: Subscription/free providers available (show provider list)
 * - tvod_only: Only rent/buy in raw TMDB data (show "not on subscription" message)
 * - none: No provider data at all
 */
export type AvailabilityHint = 'svod' | 'tvod_only' | 'none';

/**
 * Availability data for media items.
 */
export interface AvailabilityData {
  region: AvailabilityRegion | null;
  isFallback: boolean;
  link: string | null;
  stream?: WatchProvider[];
  rent?: WatchProvider[];
  buy?: WatchProvider[];
  ads?: WatchProvider[];
  free?: WatchProvider[];
  /**
   * Computed hint for UI fallback states.
   * Tells UI what to show when normalized providers are empty.
   */
  hint: AvailabilityHint;
  /**
   * TMDB watch page URL for "View on TMDB" fallback link.
   * Present when hint is 'tvod_only'.
   */
  tmdbWatchUrl?: string | null;
}
