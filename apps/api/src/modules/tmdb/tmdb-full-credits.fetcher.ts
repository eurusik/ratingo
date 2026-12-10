import { HttpStatus } from '@nestjs/common';

import { MediaType } from '@/common/enums/media-type.enum';
import { TmdbApiException } from '@/common/exceptions/external-api.exception';
import { type ResilientHttpClient } from '@/common/http/resilient-http.client';
import { type FullCredits } from '@/modules/shared/contracts';

import { extractFullCredits } from './mappers/tmdb-full-credits.mapper';
import { type TmdbRequest } from './tmdb-person.fetcher';
import { type TmdbMediaResponse } from './types/tmdb-api.types';

const FULL_CREDITS_REQUESTS: Record<MediaType, { path: string; appendToResponse: string }> = {
  [MediaType.MOVIE]: { path: 'movie', appendToResponse: 'credits' },
  [MediaType.SHOW]: { path: 'tv', appendToResponse: 'aggregate_credits' },
};

export class TmdbFullCreditsFetcher {
  constructor(
    private readonly httpClient: ResilientHttpClient,
    private readonly request: TmdbRequest,
  ) {}

  async getFullCredits(tmdbId: number, type: MediaType): Promise<FullCredits | null> {
    const { path, appendToResponse } = FULL_CREDITS_REQUESTS[type];
    try {
      const data = await this.request<TmdbMediaResponse | null>(
        `/${path}/${tmdbId}`,
        { append_to_response: appendToResponse },
        { httpClient: this.httpClient },
      );
      if (!data) throw new TmdbApiException('Empty response body', HttpStatus.BAD_GATEWAY);
      return extractFullCredits(data, type);
    } catch (error) {
      if (error instanceof TmdbApiException && error.upstreamStatus === HttpStatus.NOT_FOUND) {
        return null;
      }
      throw error;
    }
  }
}
