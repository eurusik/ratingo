import { Inject, Injectable } from '@nestjs/common';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { MediaType } from '@/common/enums/media-type.enum';
import {
  MovieNotFoundError,
  ShowNotFoundError,
} from '@/modules/catalog/domain/errors/catalog.errors';
import {
  type ITitleLookupRepository,
  TITLE_LOOKUP_REPOSITORY,
} from '@/modules/catalog/domain/repositories/title-lookup.repository.interface';
import {
  TITLE_RESOLUTION_STATUS,
  type TitleResolution,
  type TitleSlugMatch,
} from '@/modules/catalog/domain/types/title-resolution.types';
import {
  titleWordsFromSlug,
  tmdbIdFromFallbackSlug,
} from '@/modules/catalog/domain/utils/legacy-slug.utils';

@Injectable()
export class TitleResolutionService {
  constructor(
    @Inject(TITLE_LOOKUP_REPOSITORY)
    private readonly titles: ITitleLookupRepository,
  ) {}

  async resolve(type: MediaType, slug: string): Promise<TitleResolution> {
    const match =
      (await this.titles.findBySlug(type, slug)) ?? (await this.findByFallbackSlug(type, slug));
    if (match) return toResolution(match);

    const legacySlug = await this.findByLegacySlug(type, slug);
    if (legacySlug) return { status: TITLE_RESOLUTION_STATUS.READY, slug: legacySlug };

    throw type === MediaType.MOVIE ? new MovieNotFoundError(slug) : new ShowNotFoundError(slug);
  }

  private findByFallbackSlug(type: MediaType, slug: string): Promise<TitleSlugMatch | null> {
    const tmdbId = tmdbIdFromFallbackSlug(slug);
    return tmdbId === null ? Promise.resolve(null) : this.titles.findByTmdbId(type, tmdbId);
  }

  private findByLegacySlug(type: MediaType, slug: string): Promise<string | null> {
    const titleWords = titleWordsFromSlug(slug);
    return titleWords === null
      ? Promise.resolve(null)
      : this.titles.findReadySlugByOriginalTitle(type, titleWords);
  }
}

function toResolution(match: TitleSlugMatch): TitleResolution {
  if (match.ingestionStatus === IngestionStatus.READY) {
    return { status: TITLE_RESOLUTION_STATUS.READY, slug: match.slug };
  }
  return {
    status: TITLE_RESOLUTION_STATUS.PENDING,
    slug: match.slug,
    tmdbId: match.tmdbId,
    title: match.title,
  };
}
