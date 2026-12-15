import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';

import { TmdbApiException } from '@/common/exceptions/external-api.exception';
import {
  HttpError,
  ResilientHttpClient,
  type RetryConfig,
} from '@/common/http/resilient-http.client';
import tmdbConfig from '@/config/tmdb.config';
import { YEAR_SOURCE } from '@/modules/user-media/domain/constants/import.constants';
import {
  type ImportMediaType,
  type ImportTitleCandidate,
} from '@/modules/user-media/domain/entities/import-review';
import {
  pickTitleMatch,
  type TitleCandidate,
} from '@/modules/user-media/domain/policies/title-match.policy';
import {
  type CandidateSearchQuery,
  type ITmdbResolverPort,
  type TitleSearchQuery,
} from '@/modules/user-media/domain/ports/tmdb-resolver.port';

/**
 * TMDB Find API response for IMDB ID lookup.
 */
interface TmdbFindResponse {
  movie_results: Array<{ id: number }>;
  tv_results: Array<{ id: number }>;
}

interface TmdbTitleSearchResponse {
  results?: Array<{
    id: number;
    title?: string;
    original_title?: string;
    name?: string;
    original_name?: string;
    release_date?: string;
    first_air_date?: string;
    poster_path?: string | null;
    popularity?: number;
  }>;
}

const SEARCH_LANGUAGE = 'en-US';
const UKRAINIAN = 'uk-UA';
const RUSSIAN = 'ru-RU';
const RUSSIAN_ONLY_LETTERS = /[ыэёъ]/i;

interface SearchAttempt {
  title: string;
  language: string;
}

function localLanguageOf(title: string): string {
  return RUSSIAN_ONLY_LETTERS.test(title) ? RUSSIAN : UKRAINIAN;
}

function searchAttempts(query: TitleSearchQuery): SearchAttempt[] {
  const attempts = [{ title: query.title, language: SEARCH_LANGUAGE }];
  if (query.localTitle && query.localTitle !== query.title) {
    attempts.push({ title: query.localTitle, language: localLanguageOf(query.localTitle) });
  }
  return attempts;
}
const YEAR_LENGTH = 4;

function yearOf(date: string | undefined): number | null {
  const year = Number.parseInt(date?.slice(0, YEAR_LENGTH) ?? '', 10);
  return Number.isNaN(year) ? null : year;
}

const SEARCH_ENDPOINTS: Record<ImportMediaType, string> = {
  movie: '/search/movie',
  show: '/search/tv',
};

function toImportCandidates(
  data: TmdbTitleSearchResponse,
  type: ImportMediaType,
): Array<ImportTitleCandidate & { popularity: number }> {
  return (data.results ?? []).flatMap((result) => {
    const originalTitle = result.original_title || result.original_name || null;
    const title = result.title || result.name || originalTitle;
    if (!title) return [];
    return [
      {
        tmdbId: result.id,
        type,
        title,
        originalTitle: originalTitle === title ? null : originalTitle,
        year: yearOf(result.release_date ?? result.first_air_date),
        posterPath: result.poster_path ?? null,
        popularity: result.popularity ?? 0,
      },
    ];
  });
}

function toTitleCandidates(data: TmdbTitleSearchResponse): TitleCandidate[] {
  return (data.results ?? []).map((result) => ({
    tmdbId: result.id,
    title: result.title ?? result.name ?? null,
    originalTitle: result.original_title ?? result.original_name ?? null,
    year: yearOf(result.release_date ?? result.first_air_date),
  }));
}

/**
 * TMDB-specific retry configuration for resolver calls.
 * Short timeout: these are lightweight single-endpoint calls.
 */
const RESOLVER_RETRY_CONFIG: Partial<RetryConfig> = {
  maxRetries: 2,
  baseDelayMs: 500,
  maxTotalTimeMs: 15000,
  timeoutMs: 8000,
};

/**
 * Infrastructure adapter implementing ITmdbResolverPort via TMDB HTTP API.
 *
 * Uses two TMDB endpoints:
 * - /find/{imdb_id}?external_source=imdb_id — resolves IMDB → TMDB ID + type
 * - /movie/{id} or /tv/{id} — checks existence by TMDB ID + type
 *
 * TMDB-only: no Trakt/OMDb/TVMaze calls. Safe for high-throughput backfill queue.
 */
@Injectable()
export class TmdbResolverAdapter implements ITmdbResolverPort {
  private readonly logger = new Logger(TmdbResolverAdapter.name);
  private readonly httpClient: ResilientHttpClient;

  constructor(
    @Inject(tmdbConfig.KEY)
    private readonly config: ConfigType<typeof tmdbConfig>,
  ) {
    this.httpClient = new ResilientHttpClient(RESOLVER_RETRY_CONFIG);
  }

  /**
   * Finds TMDB ID and type from an IMDB ID using the TMDB Find API.
   * Movie results take precedence over TV results when both exist.
   */
  async findByImdbId(imdbId: string): Promise<{ tmdbId: number; type: 'movie' | 'show' } | null> {
    try {
      const data = await this.fetch<TmdbFindResponse>(`/find/${imdbId}`, {
        external_source: 'imdb_id',
      });

      if (data.movie_results.length > 0 && data.movie_results[0].id) {
        return { tmdbId: data.movie_results[0].id, type: 'movie' };
      }

      if (data.tv_results.length > 0 && data.tv_results[0].id) {
        return { tmdbId: data.tv_results[0].id, type: 'show' };
      }

      this.logger.debug(`TMDB Find: no results for imdbId=${imdbId}`);
      return null;
    } catch (error) {
      if (error instanceof TmdbApiException && error.details?.statusCode === HttpStatus.NOT_FOUND) {
        return null;
      }
      this.logger.error(`TMDB findByImdbId error for ${imdbId}: ${(error as Error).message}`);
      throw error;
    }
  }

  /**
   * Checks whether a media item with the given TMDB ID and type exists.
   * Returns true on HTTP 200, false on HTTP 404.
   */
  async checkExists(tmdbId: number, type: 'movie' | 'show'): Promise<boolean> {
    const prefix = type === 'movie' ? 'movie' : 'tv';

    try {
      await this.fetch<{ id: number }>(`/${prefix}/${tmdbId}`, {});
      return true;
    } catch (error) {
      if (error instanceof TmdbApiException && error.details?.statusCode === HttpStatus.NOT_FOUND) {
        return false;
      }
      this.logger.error(
        `TMDB checkExists error for ${prefix}/${tmdbId}: ${(error as Error).message}`,
      );
      throw error;
    }
  }

  async searchByTitle(
    query: TitleSearchQuery,
  ): Promise<{ tmdbId: number; type: 'movie' | 'show' } | null> {
    const endpoint = query.type === 'movie' ? '/search/movie' : '/search/tv';
    const yearParam = query.type === 'movie' ? 'year' : 'first_air_date_year';

    for (const attempt of searchAttempts(query)) {
      const baseParams = {
        query: attempt.title,
        include_adult: 'false',
        language: attempt.language,
      };
      const byYear = { ...baseParams, [yearParam]: String(query.year) };
      const paramSets =
        query.yearSource === YEAR_SOURCE.EPISODE ? [baseParams] : [byYear, baseParams];
      for (const params of paramSets) {
        const data = await this.fetch<TmdbTitleSearchResponse>(endpoint, params);
        const match = pickTitleMatch(toTitleCandidates(data), {
          title: attempt.title,
          year: query.year,
          yearSource: query.yearSource,
        });
        if (match) return { tmdbId: match.tmdbId, type: query.type };
      }
    }

    this.logger.debug({
      message: 'tmdb.title_search.no_match',
      mediaType: query.type,
      title: query.title,
      year: query.year,
    });
    return null;
  }

  async searchCandidates({
    title,
    type,
    limit,
  }: CandidateSearchQuery): Promise<ImportTitleCandidate[]> {
    const types: ImportMediaType[] = type ? [type] : ['movie', 'show'];
    const searches = await Promise.allSettled(
      types.map(async (searchType) =>
        toImportCandidates(
          await this.fetch<TmdbTitleSearchResponse>(SEARCH_ENDPOINTS[searchType], {
            query: title,
            include_adult: 'false',
            language: UKRAINIAN,
          }),
          searchType,
        ),
      ),
    );
    const found = searches.flatMap((search) =>
      search.status === 'fulfilled' ? [search.value] : [],
    );
    if (found.length === 0) {
      throw (searches.find((search) => search.status === 'rejected') as PromiseRejectedResult)
        .reason;
    }
    return found
      .flat()
      .sort((a, b) => b.popularity - a.popularity)
      .slice(0, limit)
      .map(({ popularity: _popularity, ...candidate }) => candidate);
  }

  private async fetch<T = unknown>(endpoint: string, params: Record<string, string>): Promise<T> {
    if (!this.config.apiKey) {
      throw new TmdbApiException('API key is required');
    }

    const url = new URL(`${this.config.apiUrl}${endpoint}`);
    url.searchParams.append('api_key', this.config.apiKey);

    Object.entries(params).forEach(([key, value]) => {
      url.searchParams.append(key, value);
    });

    const result = await this.httpClient.get<T>(url.toString());

    if (!result.success) {
      const { error } = result;

      if (error instanceof HttpError) {
        if (error.status === HttpStatus.NOT_FOUND) {
          throw new TmdbApiException('Resource not found', HttpStatus.NOT_FOUND);
        }
        throw new TmdbApiException(error.message, error.status);
      }

      if (result.isRetryable) {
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
