import { HttpStatus } from '@nestjs/common';

import { MediaType } from '@/common/enums/media-type.enum';
import { TmdbApiException } from '@/common/exceptions/external-api.exception';
import { ResilientHttpClient, type RetryConfig } from '@/common/http/resilient-http.client';
import { type TitleStill } from '@/modules/shared/contracts';

import { TEXTLESS_IMAGES_ONLY, TMDB_NO_LANGUAGE } from './constants/image-language.constants';
import { toTitleStills } from './mappers/tmdb-stills.mapper';
import { type TmdbRequest } from './tmdb-person.fetcher';
import { type TmdbImage, type TmdbImagesResponse } from './types/tmdb-api.types';

const TMDB_IMAGES_RETRY_CONFIG: Partial<RetryConfig> = {
  maxRetries: 1,
  baseDelayMs: 300,
  maxTotalTimeMs: 9000,
  timeoutMs: 5000,
};
const MOLDAVIAN = 'mo';
const ROMANIAN = 'ro';

interface TmdbTitleImage {
  path: string;
  language: string | null;
  width: number;
  height: number;
  voteAverage: number;
}

export interface TmdbTitleImages {
  posters: TmdbTitleImage[];
  backdrops: TmdbTitleImage[];
}

export class TmdbImagesFetcher {
  private readonly httpClient = new ResilientHttpClient(TMDB_IMAGES_RETRY_CONFIG);

  constructor(private readonly request: TmdbRequest) {}

  async getImages(tmdbId: number, type: MediaType): Promise<TmdbTitleImages> {
    const images = await this.fetchImages(tmdbId, type);
    return { posters: toTitleImages(images.posters), backdrops: toTitleImages(images.backdrops) };
  }

  async getStills(tmdbId: number, type: MediaType): Promise<TitleStill[]> {
    const { backdrops } = await this.fetchImages(tmdbId, type, {
      include_image_language: TEXTLESS_IMAGES_ONLY,
    });
    if (!backdrops) {
      throw new TmdbApiException('Response body without backdrops', HttpStatus.BAD_GATEWAY);
    }
    return toTitleStills(backdrops);
  }

  private async fetchImages(
    tmdbId: number,
    type: MediaType,
    params: Record<string, string> = {},
  ): Promise<TmdbImagesResponse> {
    const path = type === MediaType.MOVIE ? 'movie' : 'tv';
    try {
      const images = await this.request<TmdbImagesResponse | null>(
        `/${path}/${tmdbId}/images`,
        params,
        { httpClient: this.httpClient, skipLanguage: true },
      );
      return images ?? {};
    } catch (error) {
      if (error instanceof TmdbApiException && error.upstreamStatus === HttpStatus.NOT_FOUND) {
        return { posters: [], backdrops: [] };
      }
      throw error;
    }
  }
}

function toLanguage(code: string | null): string | null {
  if (code === TMDB_NO_LANGUAGE) return null;
  return code === MOLDAVIAN ? ROMANIAN : code;
}

function toTitleImages(images: readonly TmdbImage[] = []): TmdbTitleImage[] {
  return images.map(({ file_path, iso_639_1, width, height, vote_average }) => ({
    path: file_path,
    language: toLanguage(iso_639_1),
    width,
    height,
    voteAverage: vote_average,
  }));
}
