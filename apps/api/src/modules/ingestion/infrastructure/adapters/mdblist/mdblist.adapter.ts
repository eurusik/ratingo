import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { PG_INT_MAX } from '@/common/constants/database.constants';
import { MediaType } from '@/common/enums/media-type.enum';
import {
  EXTERNAL_API_PROVIDER,
  emitExternalApiFailure,
} from '@/common/events/external-api-failure.event';
import { MdblistApiException } from '@/common/exceptions/external-api.exception';
import {
  ResilientHttpClient,
  type RetryConfig,
  HttpError,
} from '@/common/http/resilient-http.client';
import mdblistConfig from '@/config/mdblist.config';
import {
  noSupplementalRatings,
  type SupplementalRatings,
  type SupplementalRatingsPort,
} from '@/modules/ingestion/domain/ports/supplemental-ratings.port';

/**
 * Single rating entry in MDBList response.
 */
interface MdblistRatingEntry {
  source: string;
  value: number | null;
  score: number | null;
  votes: number | null;
  url: string | number | null;
}

/**
 * MDBList API response shape for /tmdb/{movie|show}/{id} endpoint.
 */
interface MdblistResponse {
  title?: string;
  ids?: {
    imdb?: string | null;
    tmdb?: number | null;
    trakt?: number | null;
  };
  ratings?: MdblistRatingEntry[];
}

const MAX_SCORE = 100;
const MAX_IMDB_RATING = 10;

/**
 * Source identifiers in MDBList ratings array.
 */
const SOURCE = {
  IMDB: 'imdb',
  TOMATOES: 'tomatoes', // Rotten Tomatoes — critics (Tomatometer)
  POPCORN: 'popcorn', // Rotten Tomatoes — audience (Popcornmeter)
} as const;

const TYPE_PATH: Record<MediaType, string> = {
  [MediaType.MOVIE]: 'movie',
  [MediaType.SHOW]: 'show',
};

/**
 * MDBList retry config — aggressive on latency, conservative on attempts.
 *
 * Free-tier budget is 1000 requests/day. On a 429 ("quota exhausted"),
 * retrying does not help until the daily reset at 00:00 UTC — so we cap retries
 * at 1 to avoid burning extra quota on transient overflow.
 *
 * maxRetries=1 still covers a single network blip.
 */
const MDBLIST_RETRY_CONFIG: Partial<RetryConfig> = {
  maxRetries: 1,
  baseDelayMs: 500,
  maxTotalTimeMs: 15_000,
  timeoutMs: 10_000,
};

@Injectable()
export class MdblistAdapter implements SupplementalRatingsPort {
  private readonly logger = new Logger(MdblistAdapter.name);
  private readonly httpClient: ResilientHttpClient;

  constructor(
    @Inject(mdblistConfig.KEY)
    private readonly config: ConfigType<typeof mdblistConfig>,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.httpClient = new ResilientHttpClient(MDBLIST_RETRY_CONFIG);
  }

  /** True when an API key is configured; without it every request would fail. */
  isConfigured(): boolean {
    return Boolean(this.config.apiKey);
  }

  async getSupplementalRatings(tmdbId: number, type: MediaType): Promise<SupplementalRatings> {
    // Defensive runtime validation — BullMQ payloads are JSON and TypeScript
    // types do not survive serialisation, so a malformed payload (e.g. from
    // an older schema or a manual re-queue) could otherwise template a
    // weird string directly into the URL path.
    if (!Number.isInteger(tmdbId) || tmdbId <= 0 || tmdbId > PG_INT_MAX) {
      this.logger.warn(`MDBList skipped: invalid tmdbId=${tmdbId}`);
      return noSupplementalRatings();
    }
    // Own-property check only — bare `in` would also match prototype keys
    // like 'toString'/'constructor', defeating the purpose of this guard.
    if (!Object.prototype.hasOwnProperty.call(TYPE_PATH, type)) {
      this.logger.warn(`MDBList skipped: invalid type=${type}`);
      return noSupplementalRatings();
    }

    try {
      const data = await this.fetch<MdblistResponse | null>(tmdbId, type);

      const ratings = Array.isArray(data?.ratings) ? data.ratings : [];
      return {
        ...this.extractImdb(ratings),
        rottenTomatoesCritics: this.extractScore(ratings, SOURCE.TOMATOES),
        rottenTomatoesAudience: this.extractScore(ratings, SOURCE.POPCORN),
      };
    } catch (error) {
      const status =
        error instanceof MdblistApiException ? (error.upstreamStatus ?? 'unknown') : 'unknown';
      if (status === HttpStatus.NOT_FOUND) {
        this.logger.debug(`MDBList has no entry for tmdbId=${tmdbId} (404)`);
        return noSupplementalRatings();
      }
      this.logger.warn(`MDBList request failed for tmdbId=${tmdbId} (status=${status})`);
      throw error;
    }
  }

  /**
   * Internal request helper.
   */
  private async fetch<T>(tmdbId: number, type: MediaType): Promise<T> {
    if (!this.config.apiKey) {
      throw new MdblistApiException('API key is required');
    }

    const url = new URL(`${this.config.apiUrl}/tmdb/${TYPE_PATH[type]}/${tmdbId}`);
    url.searchParams.set('apikey', this.config.apiKey);

    const result = await this.httpClient.get<T>(url.toString());

    if (!result.success) {
      const { error } = result;

      if (error instanceof HttpError) {
        emitExternalApiFailure(this.eventEmitter, EXTERNAL_API_PROVIDER.MDBLIST, error.status);
        throw new MdblistApiException(error.message, error.status);
      }

      if (result.isRetryable) {
        throw new MdblistApiException(
          'Failed to communicate with MDBList after retries',
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }

      throw new MdblistApiException(
        'Failed to communicate with MDBList',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    return result.data;
  }

  private extractImdb(
    ratings: MdblistRatingEntry[],
  ): Pick<SupplementalRatings, 'imdbRating' | 'imdbVotes'> {
    const entry = ratings.find((rating) => rating.source === SOURCE.IMDB);
    const imdbRating = Number(entry?.value ?? NaN);
    if (!(imdbRating > 0 && imdbRating <= MAX_IMDB_RATING)) {
      return { imdbRating: null, imdbVotes: null };
    }

    const imdbVotes = Number(entry?.votes ?? NaN);
    const hasVotes = Number.isInteger(imdbVotes) && imdbVotes > 0 && imdbVotes <= PG_INT_MAX;
    return { imdbRating, imdbVotes: hasVotes ? imdbVotes : null };
  }

  /**
   * Extracts a 0-100 score for a given source from the ratings array.
   * MDBList exposes both `value` and `score` — they match for percentage
   * sources (RT), but `score` is safer as it's always normalised to 0-100.
   */
  private extractScore(ratings: MdblistRatingEntry[], source: string): number | null {
    const entry = ratings.find((r) => r.source === source);
    if (!entry) return null;

    const raw = entry.score ?? entry.value;
    if (raw == null) return null;

    const num = Number(raw);
    if (!Number.isFinite(num)) return null;

    // Clamp defensively — protects against upstream schema drift.
    return Math.max(0, Math.min(MAX_SCORE, Math.round(num)));
  }
}
