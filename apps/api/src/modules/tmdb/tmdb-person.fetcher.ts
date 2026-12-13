import { HttpStatus, Logger } from '@nestjs/common';

import { TmdbApiException } from '@/common/exceptions/external-api.exception';
import { ResilientHttpClient, type RetryConfig } from '@/common/http/resilient-http.client';
import {
  PERSON_FETCH_MODE,
  type NormalizedPerson,
  type PersonFetchMode,
} from '@/modules/shared/contracts';

import { TmdbPersonMapper } from './mappers/tmdb-person.mapper';
import type { TmdbPersonResponse } from './types/tmdb-person.types';

const TMDB_INTERACTIVE_RETRY_CONFIG: Partial<RetryConfig> = {
  maxRetries: 0,
  maxTotalTimeMs: 4000,
  timeoutMs: 4000,
};

const TMDB_PERSON_APPENDED_RESPONSES = 'combined_credits,translations,external_ids';

export type TmdbRequest = <T>(
  endpoint: string,
  params: Record<string, string>,
  options: { httpClient: ResilientHttpClient; skipLanguage?: boolean },
) => Promise<T>;

export class TmdbPersonFetcher {
  private readonly logger = new Logger(TmdbPersonFetcher.name);
  private readonly interactiveHttpClient = new ResilientHttpClient(TMDB_INTERACTIVE_RETRY_CONFIG);

  constructor(
    private readonly backgroundHttpClient: ResilientHttpClient,
    private readonly request: TmdbRequest,
  ) {}

  public async fetchPerson(
    tmdbId: number,
    mode: PersonFetchMode,
  ): Promise<NormalizedPerson | null> {
    const httpClient =
      mode === PERSON_FETCH_MODE.INTERACTIVE
        ? this.interactiveHttpClient
        : this.backgroundHttpClient;
    try {
      const data = await this.request<TmdbPersonResponse | null>(
        `/person/${tmdbId}`,
        { append_to_response: TMDB_PERSON_APPENDED_RESPONSES },
        { httpClient },
      );
      if (!data?.combined_credits || !data.name?.trim()) {
        throw new TmdbApiException('Incomplete person response', HttpStatus.BAD_GATEWAY);
      }
      return TmdbPersonMapper.toNormalizedPerson(data);
    } catch (error) {
      const statusCode = error instanceof TmdbApiException ? error.upstreamStatus : undefined;
      if (statusCode === HttpStatus.NOT_FOUND) {
        this.logger.debug({ message: 'tmdb.person.not_found', tmdbId });
        return null;
      }
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn({ message: 'tmdb.person.failed', tmdbId, mode, statusCode, reason });
      throw error;
    }
  }
}
