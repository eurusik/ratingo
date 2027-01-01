import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  DEFAULT_REGION,
  DEFAULT_LANGUAGE,
  CATALOG_DEFAULT_NEW_RELEASE_DAYS,
  MS_PER_DAY,
  NEW_RELEASES_REGION,
  NEW_RELEASES_MIN_VOTE_COUNT,
  NEW_RELEASES_MAX_PRIMARY_RELEASE_AGE_DAYS,
  UPCOMING_MOVIES_DIGITAL_LOOKAHEAD_DAYS,
  UPCOMING_MOVIES_DIGITAL_REGION,
  UPCOMING_MOVIES_MAX_PRIMARY_RELEASE_AGE_DAYS,
  UPCOMING_MOVIES_MIN_POPULARITY,
  UPCOMING_MOVIES_REGIONS,
  UPCOMING_MOVIES_THEATRICAL_LOOKAHEAD_DAYS,
} from '@/common/constants';
import { MediaType } from '@/common/enums/media-type.enum';
import {
  EXTERNAL_API_PROVIDER,
  emitExternalApiFailure,
} from '@/common/events/external-api-failure.event';
import { TmdbApiException } from '@/common/exceptions/external-api.exception';
import {
  ResilientHttpClient,
  type RetryConfig,
  HttpError,
} from '@/common/http/resilient-http.client';
import tmdbConfig from '@/config/tmdb.config';
import type { NormalizedPerson, PersonFetchMode } from '@/modules/shared/contracts';

import {
  type MetadataProviderPort,
  type NormalizedMedia,
  type NormalizedEpisode,
} from '../ingestion/public';

import { TEXTLESS_IMAGES_ONLY } from './constants/image-language.constants';
import {
  isTitleSearchItem,
  type TmdbSearchResult,
  toTmdbSearchResult,
} from './mappers/tmdb-search-result.mapper';
import { TmdbMapper } from './mappers/tmdb.mapper';
import { TmdbChangesFetcher } from './tmdb-changes.fetcher';
import { TmdbFullCreditsFetcher } from './tmdb-full-credits.fetcher';
import { TmdbImagesFetcher } from './tmdb-images.fetcher';
import { TmdbPersonFetcher } from './tmdb-person.fetcher';
import { TmdbTranslationsFetcher } from './tmdb-translations.fetcher';
import type {
  TmdbAlternativeTitle,
  TmdbMediaResponse,
  TmdbMovieResponse,
  SeasonsEpisodesResult,
  TmdbSeasonsBatchResponse,
} from './types/tmdb-api.types';
import { buildTmdbUrl } from './utils/tmdb-url.util';

/**
 * TMDB-specific retry configuration.
 * More aggressive retries since TMDB is critical for sync.
 */
const TMDB_RETRY_CONFIG: Partial<RetryConfig> = {
  maxRetries: 3,
  baseDelayMs: 1000,
  maxTotalTimeMs: 45000, // 45s total budget
  timeoutMs: 15000,
};

/** Safety limit to prevent infinite loops when paginating */
const MAX_PAGES = 10;
const TMDB_MAX_APPENDED_RESPONSES = 20;
const TMDB_THEATRICAL_RELEASE_TYPE = '3';
const TMDB_THEATRICAL_OR_LIMITED_RELEASE_TYPES = '3|2';
const TMDB_DIGITAL_RELEASE_TYPE = '4';

interface UpcomingDiscoverQuery {
  region: string;
  releaseTypes: string;
  lookaheadDays: number;
}

const UPCOMING_DISCOVER_QUERIES: readonly UpcomingDiscoverQuery[] = [
  ...UPCOMING_MOVIES_REGIONS.map((region) => ({
    region,
    releaseTypes: TMDB_THEATRICAL_OR_LIMITED_RELEASE_TYPES,
    lookaheadDays: UPCOMING_MOVIES_THEATRICAL_LOOKAHEAD_DAYS,
  })),
  {
    region: UPCOMING_MOVIES_DIGITAL_REGION,
    releaseTypes: TMDB_DIGITAL_RELEASE_TYPE,
    lookaheadDays: UPCOMING_MOVIES_DIGITAL_LOOKAHEAD_DAYS,
  },
];

/**
 * TMDB API response for paginated results.
 */
interface TmdbPaginatedResponse {
  results?: TmdbResultItem[];
  total_pages: number;
  total_results: number;
  page: number;
}

/**
 * TMDB result item from paginated endpoints.
 */
interface TmdbResultItem {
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
  popularity?: number;
}

/**
 * Implementation of MetadataProvider for The Movie Database (TMDB) API v3.
 * Handles fetching, error handling (404s), and mapping to domain models.
 */
@Injectable()
export class TmdbAdapter implements MetadataProviderPort {
  public readonly providerName = 'tmdb';
  private readonly logger = new Logger(TmdbAdapter.name);
  private readonly DEFAULT_LANG = DEFAULT_LANGUAGE;
  private readonly httpClient = new ResilientHttpClient(TMDB_RETRY_CONFIG);
  private readonly request = this.fetch.bind(this);
  private readonly personFetcher = new TmdbPersonFetcher(this.httpClient, this.request);
  public readonly fullCreditsFetcher = new TmdbFullCreditsFetcher(this.httpClient, this.request);
  public readonly changesFetcher = new TmdbChangesFetcher(this.httpClient, this.request);
  public readonly images = new TmdbImagesFetcher(this.request);
  public readonly translations = new TmdbTranslationsFetcher(this.httpClient, this.request);

  constructor(
    @Inject(tmdbConfig.KEY)
    private readonly config: ConfigType<typeof tmdbConfig>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Fetches full movie details including credits and videos in a single request.
   * Returns null if the resource is not found (404).
   */
  public async getMovie(tmdbId: number): Promise<NormalizedMedia | null> {
    try {
      const data = await this.fetch<TmdbMediaResponse | null>(`/movie/${tmdbId}`, {
        append_to_response:
          'credits,videos,images,release_dates,watch/providers,alternative_titles',
        include_video_language: 'uk,en',
        include_image_language: TEXTLESS_IMAGES_ONLY,
      });
      if (!data) throw new TmdbApiException('Empty response body', HttpStatus.BAD_GATEWAY);
      const result = TmdbMapper.toDomain(data, MediaType.MOVIE);
      // Fallback: if no localized data, create minimal object for import
      if (!result && data.id) {
        const releaseDateStr = 'release_date' in data ? data.release_date : null;
        const movieData = data as TmdbMediaResponse & {
          production_countries?: Array<{ iso_3166_1: string }>;
        };
        return {
          externalIds: {
            tmdbId: data.id,
            imdbId: ('imdb_id' in data ? data.imdb_id : null) || null,
          },
          type: MediaType.MOVIE,
          title:
            ('title' in data ? data.title : '') ||
            ('original_title' in data ? data.original_title : '') ||
            `TMDB #${tmdbId}`,
          originalTitle: ('original_title' in data ? data.original_title : null) || null,
          overview: data.overview || null,
          slug: '',
          posterPath: data.poster_path || null,
          backdropPath: data.backdrop_path || null,
          rating: data.vote_average || 0,
          voteCount: data.vote_count || 0,
          popularity: data.popularity || 0,
          releaseDate: releaseDateStr ? new Date(releaseDateStr) : null,
          genres: [],
          videos: [],
          credits: { cast: [], crew: [] },
          watchProvidersRaw: {},
          isAdult: data.adult || false,
          // Preserve origin metadata even in fallback path
          originCountries: movieData.production_countries?.map((c) => c.iso_3166_1) ?? null,
          originalLanguage: data.original_language || null,
          alternativeTitles: [],
        } as NormalizedMedia;
      }
      return result;
    } catch (error) {
      if (error instanceof TmdbApiException && error.details?.statusCode === HttpStatus.NOT_FOUND) {
        this.logger.warn(`TMDB movie ${tmdbId} not found (404)`);
        return null;
      }
      this.logger.error(`TMDB getMovie error for ${tmdbId}:`, error);
      throw error;
    }
  }

  /**
   * Fetches full show details including aggregate credits and videos.
   * Returns null if the resource is not found (404).
   */
  public async getShow(tmdbId: number): Promise<NormalizedMedia | null> {
    try {
      const data = await this.fetch<TmdbMediaResponse | null>(`/tv/${tmdbId}`, {
        append_to_response:
          'external_ids,aggregate_credits,videos,images,content_ratings,watch/providers,alternative_titles',
        include_video_language: 'uk,en',
        include_image_language: TEXTLESS_IMAGES_ONLY,
      });
      if (!data) throw new TmdbApiException('Empty response body', HttpStatus.BAD_GATEWAY);
      const result = TmdbMapper.toDomain(data, MediaType.SHOW);
      // Fallback: if no localized data, create minimal object for import
      if (!result && data.id) {
        const releaseDateStr = 'first_air_date' in data ? data.first_air_date : null;
        const showData = data as TmdbMediaResponse & { origin_country?: string[] };
        return {
          externalIds: { tmdbId: data.id, imdbId: data.external_ids?.imdb_id || null },
          type: MediaType.SHOW,
          title:
            ('name' in data ? data.name : '') ||
            ('original_name' in data ? data.original_name : '') ||
            `TMDB #${tmdbId}`,
          originalTitle: ('original_name' in data ? data.original_name : null) || null,
          overview: data.overview || null,
          slug: '',
          posterPath: data.poster_path || null,
          backdropPath: data.backdrop_path || null,
          rating: data.vote_average || 0,
          voteCount: data.vote_count || 0,
          popularity: data.popularity || 0,
          releaseDate: releaseDateStr ? new Date(releaseDateStr) : null,
          genres: [],
          videos: [],
          credits: { cast: [], crew: [] },
          watchProvidersRaw: {},
          isAdult: data.adult || false,
          // Preserve origin metadata even in fallback path
          originCountries: showData.origin_country ?? null,
          originalLanguage: data.original_language || null,
          alternativeTitles: [],
        } as NormalizedMedia;
      }
      return result;
    } catch (error) {
      if (error instanceof TmdbApiException && error.details?.statusCode === HttpStatus.NOT_FOUND) {
        this.logger.warn(`TMDB show ${tmdbId} not found (404)`);
        return null;
      }
      this.logger.error(`TMDB getShow error for ${tmdbId}:`, error);
      throw error;
    }
  }

  public getPerson(tmdbId: number, mode: PersonFetchMode): Promise<NormalizedPerson | null> {
    return this.personFetcher.fetchPerson(tmdbId, mode);
  }

  /**
   * Fetches only alternative titles for a media item from TMDB.
   * Uses dedicated lightweight endpoints (no credits/videos/providers).
   * Returns empty array on 404.
   */
  public async getAlternativeTitles(
    tmdbId: number,
    type: MediaType,
  ): Promise<TmdbAlternativeTitle[]> {
    const endpoint =
      type === MediaType.MOVIE
        ? `/movie/${tmdbId}/alternative_titles`
        : `/tv/${tmdbId}/alternative_titles`;

    try {
      const data = await this.fetch<{
        titles?: TmdbAlternativeTitle[];
        results?: TmdbAlternativeTitle[];
      }>(endpoint, {}, { skipLanguage: true });

      return data.titles ?? data.results ?? [];
    } catch (error) {
      if (error instanceof TmdbApiException && error.details?.statusCode === HttpStatus.NOT_FOUND) {
        return [];
      }
      throw error;
    }
  }

  /**
   * Fetches only external IDs (IMDb) for a media item.
   * Lightweight: single TMDB call, no credits/videos/providers.
   * Returns null on 404.
   */
  public async getExternalIds(
    tmdbId: number,
    type: MediaType,
  ): Promise<{ imdbId: string | null } | null> {
    const prefix = type === MediaType.MOVIE ? 'movie' : 'tv';
    const endpoint = `/${prefix}/${tmdbId}`;

    try {
      const data = await this.fetch<TmdbMediaResponse>(endpoint, {
        append_to_response: 'external_ids',
      });

      const imdbId =
        data.external_ids?.imdb_id ||
        (type === MediaType.MOVIE ? (data as TmdbMovieResponse).imdb_id : null) ||
        null;

      return { imdbId };
    } catch (error) {
      if (error instanceof TmdbApiException && error.details?.statusCode === HttpStatus.NOT_FOUND) {
        this.logger.warn(`TMDB ${prefix} ${tmdbId} not found (404)`);
        return null;
      }
      throw error;
    }
  }

  /**
   * Fetches trending media for the day.
   * Supports filtering by media type (movie/show).
   */
  public async getTrending(
    page = 1,
    type?: MediaType,
  ): Promise<{ tmdbId: number; type: MediaType }[]> {
    let endpoint = '/trending/all/day';

    if (type) {
      const tmdbType = type === MediaType.MOVIE ? 'movie' : 'tv';
      endpoint = `/trending/${tmdbType}/day`;
    }

    const data = await this.fetch<TmdbPaginatedResponse>(endpoint, { page: page.toString() });

    return (data.results ?? [])
      .filter((item) => item.media_type !== 'person')
      .map((item) => ({
        tmdbId: item.id,
        // If specific type endpoint used, media_type might be missing in result, so use the requested type
        type: type || (item.media_type === 'movie' ? MediaType.MOVIE : MediaType.SHOW),
      }));
  }

  /**
   * Retrieves IDs of movies currently playing in theaters.
   * Uses TMDB's now_playing endpoint which handles the "in theaters" logic.
   *
   * @param {string} region - ISO 3166-1 country code
   * @returns {Promise<number[]>} Array of TMDB movie IDs
   */
  public async getNowPlayingIds(region = DEFAULT_REGION): Promise<number[]> {
    const ids: number[] = [];
    let pagesFetched = 0;
    let totalPages = 0;

    // Fetch all pages (with safety limit to prevent infinite loops)
    for (let page = 1; page <= MAX_PAGES; page++) {
      const data = await this.fetch<TmdbPaginatedResponse>('/movie/now_playing', {
        region,
        page: page.toString(),
      });

      const pageIds = (data.results ?? []).map((m) => m.id);
      ids.push(...pageIds);

      pagesFetched = page;
      totalPages = data.total_pages;

      // Stop if we've reached the last page
      if (page >= data.total_pages) break;
    }

    this.logger.log(
      `now_playing region=${region} pagesFetched=${pagesFetched} totalPages=${totalPages} idsFound=${ids.length}`,
    );

    return ids;
  }

  /**
   * Retrieves IDs of newly released movies (theatrical).
   * Uses discover endpoint with release date filters.
   *
   * @param {number} daysBack - How far back to look for releases
   * @param {string} region - ISO 3166-1 country code
   * @returns {Promise<number[]>} Array of TMDB movie IDs
   */
  public async getNewReleaseIds(
    daysBack = CATALOG_DEFAULT_NEW_RELEASE_DAYS,
    region = NEW_RELEASES_REGION,
  ): Promise<number[]> {
    const query = this.buildNewReleasesQuery(daysBack, region);
    const { ids, pagesFetched, totalPages } = await this.discoverMovieIds(query);

    if (totalPages > MAX_PAGES) {
      this.logger.warn(
        `New releases limit reached: fetched ${MAX_PAGES} pages, but total is ${totalPages}. Some releases may be missed.`,
      );
    }

    this.logger.log(
      `new_releases region=${region} daysBack=${daysBack} pagesFetched=${pagesFetched} totalPages=${totalPages} idsFound=${ids.length}`,
    );

    return ids;
  }

  private buildNewReleasesQuery(daysBack: number, region: string): Record<string, string> {
    const now = Date.now();
    const daysAgo = (days: number) => new Date(now - days * MS_PER_DAY).toISOString().split('T')[0];

    return {
      region,
      'release_date.gte': daysAgo(daysBack),
      'release_date.lte': daysAgo(0),
      'primary_release_date.gte': daysAgo(NEW_RELEASES_MAX_PRIMARY_RELEASE_AGE_DAYS),
      with_release_type: TMDB_THEATRICAL_RELEASE_TYPE,
      'vote_count.gte': NEW_RELEASES_MIN_VOTE_COUNT.toString(),
      sort_by: 'popularity.desc',
    };
  }

  public async getUpcomingMovieIds(
    minPopularity = UPCOMING_MOVIES_MIN_POPULARITY,
  ): Promise<number[]> {
    const ids = new Set<number>();

    for (const query of UPCOMING_DISCOVER_QUERIES) {
      const queryIds = await this.discoverUpcomingIds(query, minPopularity);
      queryIds.forEach((id) => ids.add(id));
    }

    return [...ids];
  }

  private async discoverUpcomingIds(
    query: UpcomingDiscoverQuery,
    minPopularity: number,
  ): Promise<number[]> {
    const { ids, pagesFetched, totalPages } = await this.discoverMovieIds(
      this.buildUpcomingQuery(query),
      minPopularity,
    );

    this.logger.log(
      `upcoming region=${query.region} releaseTypes=${query.releaseTypes} lookaheadDays=${query.lookaheadDays} pagesFetched=${pagesFetched} totalPages=${totalPages} idsFound=${ids.length}`,
    );

    return ids;
  }

  private async discoverMovieIds(
    params: Record<string, string>,
    minPopularity = 0,
  ): Promise<{ ids: number[]; pagesFetched: number; totalPages: number }> {
    const ids: number[] = [];
    let pagesFetched = 0;
    let totalPages = 0;

    for (let page = 1; page <= MAX_PAGES; page++) {
      const data = await this.fetch<TmdbPaginatedResponse>('/discover/movie', {
        ...params,
        page: page.toString(),
      });

      const results = data.results ?? [];
      const kept = results.filter((m) => (m.popularity ?? 0) >= minPopularity);
      ids.push(...kept.map((m) => m.id));

      pagesFetched = page;
      totalPages = data.total_pages;

      const reachedPopularityFloor = kept.length < results.length;
      if (reachedPopularityFloor || page >= data.total_pages) break;
    }

    return { ids, pagesFetched, totalPages };
  }

  private buildUpcomingQuery(query: UpcomingDiscoverQuery): Record<string, string> {
    const now = Date.now();
    const daysAhead = (days: number) =>
      new Date(now + days * MS_PER_DAY).toISOString().split('T')[0];

    return {
      region: query.region,
      'release_date.gte': daysAhead(0),
      'release_date.lte': daysAhead(query.lookaheadDays),
      'primary_release_date.gte': daysAhead(-UPCOMING_MOVIES_MAX_PRIMARY_RELEASE_AGE_DAYS),
      with_release_type: query.releaseTypes,
      sort_by: 'popularity.desc',
    };
  }

  /**
   * Fetches episodes for a specific season from TMDB.
   * Used as fallback when TVMaze has no data for the show.
   * Returns empty array on 404.
   */
  public async getSeasonEpisodes(
    tmdbId: number,
    seasonNumber: number,
  ): Promise<NormalizedEpisode[]> {
    const { episodesBySeason } = await this.getSeasonsEpisodes(tmdbId, [seasonNumber]);
    return episodesBySeason.get(seasonNumber) ?? [];
  }

  public async getSeasonsEpisodes(
    tmdbId: number,
    seasonNumbers: readonly number[],
    language: string = this.DEFAULT_LANG,
  ): Promise<SeasonsEpisodesResult> {
    const result: SeasonsEpisodesResult = {
      episodesBySeason: new Map(),
      failedSeasons: [],
      listedSeasons: [],
    };

    for (let start = 0; start < seasonNumbers.length; start += TMDB_MAX_APPENDED_RESPONSES) {
      const batch = seasonNumbers.slice(start, start + TMDB_MAX_APPENDED_RESPONSES);
      try {
        const { seasons, listedSeasons } = await this.fetchSeasonsBatch(tmdbId, batch, language);
        seasons.forEach((episodes, season) => result.episodesBySeason.set(season, episodes));
        if (result.listedSeasons.length === 0) result.listedSeasons = listedSeasons;
      } catch (error) {
        result.failedSeasons.push(...batch);
        const { message } = error as Error;
        this.logger.warn({
          message: 'TMDB seasons failed',
          tmdbId,
          seasons: batch,
          error: message,
        });
      }
    }

    return result;
  }

  private async fetchSeasonsBatch(
    tmdbId: number,
    batch: readonly number[],
    language: string,
  ): Promise<{ seasons: Map<number, NormalizedEpisode[]>; listedSeasons: number[] }> {
    const seasons = new Map<number, NormalizedEpisode[]>();
    const notFound: TmdbSeasonsBatchResponse = {};
    const data = await this.fetch<TmdbSeasonsBatchResponse>(
      `/tv/${tmdbId}`,
      { language, append_to_response: batch.map((season) => `season/${season}`).join(',') },
      { skipLanguage: true },
    ).catch((error: unknown) => {
      if (error instanceof TmdbApiException && error.details?.statusCode === HttpStatus.NOT_FOUND) {
        return notFound;
      }
      throw error;
    });
    for (const season of batch) {
      const seasonData = data[`season/${season}`];
      if (seasonData) seasons.set(season, TmdbMapper.toSeasonEpisodes(seasonData));
    }
    const listedSeasons = (data.seasons ?? []).map(({ season_number }) => season_number);
    return { seasons, listedSeasons };
  }

  /**
   * Performs a multi-search (movies & shows).
   *
   * @param {string} query - Search string
   * @param {number} page - Page number
   * @returns {Promise<TmdbSearchResult[]>} Search results
   */
  public async searchMulti(query: string, page = 1): Promise<TmdbSearchResult[]> {
    // TMDB search works with any language query but returns localized titles
    // when language param is set. We keep uk-UA to get Ukrainian titles.
    const data = await this.fetch<TmdbPaginatedResponse>('/search/multi', {
      query,
      page: page.toString(),
      include_adult: 'false',
    });

    return (data.results ?? []).filter(isTitleSearchItem).map(toTmdbSearchResult);
  }

  /**
   * Helper method to perform fetch requests with retry logic.
   * Uses ResilientHttpClient for automatic retries with exponential backoff.
   */
  private async fetch<T = unknown>(
    endpoint: string,
    params: Record<string, string> = {},
    options: { skipLanguage?: boolean; httpClient?: ResilientHttpClient } = {},
  ): Promise<T> {
    if (!this.config.apiKey) {
      throw new TmdbApiException('API key is required');
    }

    const url = buildTmdbUrl(`${this.config.apiUrl}${endpoint}`, {
      api_key: this.config.apiKey,
      ...(options.skipLanguage ? {} : { language: this.DEFAULT_LANG }),
      ...params,
    });
    const result = await (options.httpClient ?? this.httpClient).get<T>(url);

    if (!result.success) {
      const { error } = result;

      if (error instanceof HttpError) {
        if (error.status === HttpStatus.NOT_FOUND) {
          throw new TmdbApiException('Resource not found', HttpStatus.NOT_FOUND);
        }
        emitExternalApiFailure(this.eventEmitter, EXTERNAL_API_PROVIDER.TMDB, error.status);
        throw TmdbApiException.fromHttpError(error);
      }

      // Network/timeout errors after all retries
      if (result.isRetryable) {
        this.logger.error(`TMDB request failed after ${result.attempts} attempts: ${endpoint}`);
        throw new TmdbApiException(
          'Failed to communicate with TMDB after retries',
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }

      throw new TmdbApiException(
        'Failed to communicate with TMDB',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    return result.data;
  }
}
