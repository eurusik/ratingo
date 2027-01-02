import { type IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { type MediaType } from '@/common/enums/media-type.enum';
import {
  type VideoSiteEnum,
  type VideoTypeEnum,
  type VideoLanguageEnum,
} from '@/common/enums/video.enum';

import { type AgeRating } from './age-rating';
import { type ContentClass } from './content-class';
import { type TitleStill } from './title-stills';

/**
 * Cast member representation in normalized credits.
 */
export interface CastMember {
  tmdbId: number;
  name: string;
  character: string;
  profilePath: string | null;
  order: number;
}

/**
 * Crew member representation in normalized credits.
 */
export interface CrewMember {
  tmdbId: number;
  name: string;
  job: string;
  department: string;
  profilePath: string | null;
}

/**
 * Normalized credits object.
 */
export interface Credits {
  cast: CastMember[];
  crew: CrewMember[];
}

export interface FullCreditPerson {
  personTmdbId: number;
  name: string;
  originalName: string | null;
  profilePath: string | null;
}

export interface FullCastCredit extends FullCreditPerson {
  characters: string[];
  billingOrder: number | null;
  episodeCount: number | null;
}

export interface FullCrewCredit extends FullCreditPerson {
  department: string | null;
  job: string;
  episodeCount: number | null;
}

export interface FullCredits {
  cast: FullCastCredit[] | null;
  crew: FullCrewCredit[] | null;
}

/**
 * Watch provider definition.
 */
export interface WatchProvider {
  providerId: number;
  name: string;
  logoPath: string | null;
  displayPriority?: number;
}

/**
 * Availability for a single region.
 */
interface WatchProviderRegion {
  link: string | null;
  flatrate?: WatchProvider[]; // TMDB calls this 'flatrate'
  rent?: WatchProvider[];
  buy?: WatchProvider[];
  ads?: WatchProvider[];
  free?: WatchProvider[];
}

/**
 * Map of region code to watch providers availability.
 */
export type WatchProvidersMap = Record<string, WatchProviderRegion>;

/**
 * Normalized episode payload.
 */
export interface NormalizedEpisode {
  tmdbId?: number;
  number: number;
  title: string;
  originalTitle?: string | null;
  originalTitleLanguage?: string | null;
  overview?: string | null;
  airDate?: Date | null;
  airDateDayOnly?: boolean;
  replacesStoredAirDate?: boolean;
  runtime?: number | null;
  stillPath?: string | null;
  rating?: number | null;
}

/**
 * Normalized season payload.
 */
export interface NormalizedSeason {
  tmdbId?: number;
  number: number;
  name?: string | null;
  overview?: string | null;
  posterPath?: string | null;
  airDate?: Date | null;
  episodeCount?: number;
  episodes: NormalizedEpisode[];
}

export interface EpisodePlace {
  seasonNumber: number;
  number: number;
}

export interface RenumberedEpisode {
  from: EpisodePlace;
  to: EpisodePlace;
  airDate: Date;
}

/**
 * Normalized video payload.
 */
export interface NormalizedVideo {
  key: string;
  name: string;
  site: VideoSiteEnum;
  type: VideoTypeEnum;
  official: boolean;
  language: VideoLanguageEnum; // iso_639_1
  country: string; // iso_3166_1
}

/**
 * Represents the "Clean" data structure used internally by our system.
 * All external API responses must be converted to this format before processing.
 */
export interface NormalizedMedia {
  externalIds: {
    tmdbId: number;
    imdbId?: string | null;
    traktId?: number | null;
  };

  type: MediaType;
  title: string;
  originalTitle?: string | null;
  englishTitle?: string | null;
  /** Alternative/alias titles for improved search (from TMDB alternative_titles) */
  alternativeTitles?: string[];
  overview?: string | null;
  tagline?: string | null;
  ageRating?: AgeRating | null;
  usCertification?: string | null;

  ingestionStatus?: IngestionStatus;

  /** Generated SEO-friendly slug */
  slug: string;

  posterPath?: string | null;
  backdropPath?: string | null;

  /** Normalized 0-10 scale */
  rating: number;
  voteCount: number;
  popularity: number;

  // External Ratings (Optional)
  ratingImdb?: number | null;
  voteCountImdb?: number | null;
  ratingMetacritic?: number | null;
  /** Rotten Tomatoes critics score (Tomatometer) — 0-100 */
  ratingRottenTomatoes?: number | null;
  /** Rotten Tomatoes audience score (Popcornmeter) — 0-100 */
  ratingRottenTomatoesAudience?: number | null;
  ratingTrakt?: number | null;
  voteCountTrakt?: number | null;

  /** Synthetic score for sorting trending lists. Null if not in trends. */
  trendingScore?: number;
  /** Position in TMDB trending list (1 = top). Null if not in trends. */
  trendingRank?: number;
  /** When last updated by trending sync */
  trendingUpdatedAt?: Date;

  // Ratingo Score (calculated)
  ratingoScore?: number; // Main composite score (0-1)
  qualityScore?: number | null; // Rating-based component (0-1)
  popularityScore?: number; // Popularity-based component (0-1)
  freshnessScore?: number; // Time-based component (0-1)

  /** Number of active watchers (Trakt/Realtime) */
  watchersCount?: number | null;

  /** Total unique watchers all time (Trakt stats) */
  totalWatchers?: number | null;

  /** First air date for shows */
  releaseDate?: Date | null;
  status?: string | null;
  isAdult: boolean;

  /** Origin countries (ISO 3166-1 alpha-2 codes) - for catalog policy */
  originCountries?: string[] | null;
  /** Original language (ISO 639-1 code) - for catalog policy */
  originalLanguage?: string | null;
  /** Content classification for catalog policy filtering */
  contentClass?: ContentClass;

  details?: {
    runtime?: number | null;
    budget?: number | null;
    revenue?: number | null;

    totalSeasons?: number | null;
    totalEpisodes?: number | null;
    lastAirDate?: Date | null;
    nextAirDate?: Date | null;
    status?: string | null;
    seasons?: NormalizedSeason[];
    renumberedEpisodes?: RenumberedEpisode[];

    // Release dates (movies only)
    theatricalReleaseDate?: Date | null;
    digitalReleaseDate?: Date | null;
    releases?: Array<{
      country: string;
      type: number;
      date: string;
      certification?: string;
    }>;
  };

  genres: Array<{
    tmdbId: number;
    name: string;
    slug: string;
  }>;

  videos?: NormalizedVideo[];
  stills?: TitleStill[];
  credits: Credits;
  fullCredits?: FullCredits;

  /**
   * Raw watch providers data from TMDB.
   * @deprecated Use media_watch_offers for normalized data.
   */
  watchProvidersRaw?: WatchProvidersMap | null;
}
