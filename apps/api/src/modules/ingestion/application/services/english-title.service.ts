import { Inject, Injectable, Logger } from '@nestjs/common';

import { errorMessage } from '@/common/utils/error.utils';
import { type NormalizedMedia } from '@/modules/ingestion/domain/models/normalized-media.model';
import {
  ENGLISH_TITLES_REPOSITORY,
  type IEnglishTitlesRepository,
} from '@/modules/ingestion/domain/repositories/english-titles.repository.interface';
import { hasNonLatinLetter } from '@/modules/ingestion/domain/title-script';
import { TmdbAdapter } from '@/modules/tmdb/public';

@Injectable()
export class EnglishTitleService {
  private readonly logger = new Logger(EnglishTitleService.name);

  constructor(
    @Inject(ENGLISH_TITLES_REPOSITORY)
    private readonly repository: IEnglishTitlesRepository,
    private readonly tmdbAdapter: TmdbAdapter,
  ) {}

  async attach(media: NormalizedMedia): Promise<NormalizedMedia> {
    if (media.englishTitle || !hasNonLatinLetter(media.originalTitle)) return media;
    const { tmdbId } = media.externalIds;
    try {
      if (await this.repository.hasEnglishTitle(media.type, tmdbId)) return media;
      const englishTitle = await this.tmdbAdapter.translations.getEnglishTitle(tmdbId, media.type);
      return englishTitle ? { ...media, englishTitle } : media;
    } catch (err) {
      this.logger.warn({
        message: 'English title lookup failed',
        tmdbId,
        type: media.type,
        error: errorMessage(err),
      });
      return media;
    }
  }
}
