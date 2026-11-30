import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { MediaType } from '@/common/enums/media-type.enum';
import {
  EXTERNAL_API_PROVIDER,
  emitExternalApiFailure,
} from '@/common/events/external-api-failure.event';
import { OmdbApiException } from '@/common/exceptions/external-api.exception';
import {
  ResilientHttpClient,
  type RetryConfig,
  HttpError,
} from '@/common/http/resilient-http.client';
import omdbConfig, { OMDB_DISABLED_REASON } from '@/config/omdb.config';
import {
  type AggregatedRatings,
  type AggregatedRatingsPort,
} from '@/modules/ingestion/domain/ports/aggregated-ratings.port';

/**
 * OMDb API rating source entry.
 */
interface OmdbRating {
  Source: string;
  Value: string;
}

/**
 * OMDb API response for media lookup.
 */
interface OmdbResponse {
  Title?: string;
  Year?: string;
  imdbRating?: string;
  imdbVotes?: string;
  Metascore?: string;
  Ratings?: OmdbRating[];
  Response?: string;
  Error?: string;
}

/**
 * OMDb-specific retry configuration.
 * Best-effort enrichment - don't block too long.
 */
const OMDB_RETRY_CONFIG: Partial<RetryConfig> = {
  maxRetries: 2,
  baseDelayMs: 500,
  maxTotalTimeMs: 15000, // 15s total budget (best-effort)
  timeoutMs: 10000,
};

const NO_AGGREGATED_RATINGS: AggregatedRatings = Object.freeze({
  imdbRating: null,
  imdbVotes: null,
  rottenTomatoes: null,
  metacritic: null,
  metascore: null,
});

/**
 * Adapter for OMDb API.
 * Used primarily for fetching additional ratings (IMDb, Rotten Tomatoes, Metacritic).
 */
@Injectable()
export class OmdbAdapter implements AggregatedRatingsPort {
  private readonly logger = new Logger(OmdbAdapter.name);
  private readonly httpClient: ResilientHttpClient;

  // OMDb specific constants
  private readonly NA_VALUE = 'N/A';
  private readonly SOURCE_ROTTEN_TOMATOES = 'Rotten Tomatoes';
  private readonly SOURCE_METACRITIC = 'Metacritic';

  // Mapping our types to OMDb types
  private readonly TYPE_MAPPING = {
    [MediaType.MOVIE]: 'movie',
    [MediaType.SHOW]: 'series',
  };

  constructor(
    @Inject(omdbConfig.KEY)
    private readonly config: ConfigType<typeof omdbConfig>,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.httpClient = new ResilientHttpClient(OMDB_RETRY_CONFIG);
    if (!this.isConfigured()) {
      this.logger.log({ message: 'omdb.disabled', reason: OMDB_DISABLED_REASON });
    }
  }

  private isConfigured(): boolean {
    return Boolean(this.config.apiKey);
  }

  /**
   * Internal helper to make requests to OMDb with retry logic.
   *
   * @param {Record<string, string>} params - Query parameters
   * @returns {Promise<T>} Typed response
   */
  private async fetch<T>(params: Record<string, string>): Promise<T> {
    if (!this.config.apiKey) {
      throw new OmdbApiException('API key is required');
    }

    const url = new URL(this.config.apiUrl);
    url.searchParams.set('apikey', this.config.apiKey);
    Object.entries(params).forEach(([key, value]) => {
      url.searchParams.set(key, value);
    });

    const result = await this.httpClient.get<T>(url.toString());

    if (!result.success) {
      const { error } = result;

      if (error instanceof HttpError) {
        emitExternalApiFailure(this.eventEmitter, EXTERNAL_API_PROVIDER.OMDB, error.status);
        throw new OmdbApiException(error.message, error.status);
      }

      // Network/timeout errors after all retries
      if (result.isRetryable) {
        this.logger.warn(`OMDb request failed after ${result.attempts} attempts`);
        throw new OmdbApiException(
          'Failed to communicate with OMDb after retries',
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }

      throw new OmdbApiException(
        'Failed to communicate with OMDb',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    return result.data as T;
  }

  /**
   * Fetches aggregated ratings (IMDb, Rotten Tomatoes, Metacritic) for a media item.
   *
   * @param {string} imdbId - The IMDb ID of the content (e.g. tt1234567)
   * @param {MediaType} type - Type of content (MOVIE or SHOW)
   * @returns {Promise<AggregatedRatings>} Object containing available ratings
   */
  async getAggregatedRatings(imdbId: string, type: MediaType): Promise<AggregatedRatings> {
    if (!this.isConfigured()) return NO_AGGREGATED_RATINGS;
    try {
      const omdbType = this.TYPE_MAPPING[type];
      const data = await this.fetch<OmdbResponse>({ i: imdbId, type: omdbType });

      const imdbRating =
        data.imdbRating && data.imdbRating !== this.NA_VALUE ? parseFloat(data.imdbRating) : null;

      const imdbVotes =
        data.imdbVotes && data.imdbVotes !== this.NA_VALUE
          ? parseInt(String(data.imdbVotes).replace(/,/g, ''), 10)
          : null;

      let rottenTomatoes: number | null = null;
      let metacritic: number | null = null;

      if (Array.isArray(data.Ratings)) {
        rottenTomatoes = this.extractRottenTomatoesRating(data.Ratings);
        metacritic = this.extractMetacriticRating(data.Ratings);
      }

      const metascore =
        data.Metascore && data.Metascore !== this.NA_VALUE ? parseInt(data.Metascore, 10) : null;

      return { imdbRating, imdbVotes, rottenTomatoes, metacritic, metascore };
    } catch (error) {
      // Best-effort: log warning but don't fail the job
      const status =
        error instanceof OmdbApiException ? (error.upstreamStatus ?? 'unknown') : 'unknown';
      this.logger.warn(`OMDb enrichment skipped for ${imdbId} (status=${status})`);
      return NO_AGGREGATED_RATINGS;
    }
  }

  /**
   * Extracts Rotten Tomatoes rating from OMDb ratings array.
   */
  private extractRottenTomatoesRating(ratings: OmdbRating[]): number | null {
    const rt = ratings.find((r) => r.Source === this.SOURCE_ROTTEN_TOMATOES);
    if (!rt?.Value) return null;
    const match = rt.Value.match(/(\d+)%/);
    return match ? parseInt(match[1], 10) : null;
  }

  /**
   * Extracts Metacritic rating from OMDb ratings array.
   */
  private extractMetacriticRating(ratings: OmdbRating[]): number | null {
    const mc = ratings.find((r) => r.Source === this.SOURCE_METACRITIC);
    if (!mc?.Value) return null;
    const match = mc.Value.match(/(\d+)/);
    return match ? parseInt(match[1], 10) : null;
  }
}
