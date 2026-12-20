import { HttpStatus } from '@nestjs/common';

import { MediaType } from '@/common/enums/media-type.enum';
import { TmdbApiException } from '@/common/exceptions/external-api.exception';
import { type ResilientHttpClient } from '@/common/http/resilient-http.client';

import { englishTitleFromTranslations } from './mappers/tmdb.mapper';
import { type TmdbRequest } from './tmdb-person.fetcher';
import { type TmdbTranslations } from './types/tmdb-api.types';

export class TmdbTranslationsFetcher {
  constructor(
    private readonly httpClient: ResilientHttpClient,
    private readonly request: TmdbRequest,
  ) {}

  async getEnglishTitle(tmdbId: number, type: MediaType): Promise<string | null> {
    const path = type === MediaType.MOVIE ? 'movie' : 'tv';
    try {
      const data = await this.request<TmdbTranslations | null>(
        `/${path}/${tmdbId}/translations`,
        {},
        { httpClient: this.httpClient, skipLanguage: true },
      );
      return englishTitleFromTranslations(data);
    } catch (error) {
      if (error instanceof TmdbApiException && error.details?.statusCode === HttpStatus.NOT_FOUND) {
        return null;
      }
      throw error;
    }
  }
}
