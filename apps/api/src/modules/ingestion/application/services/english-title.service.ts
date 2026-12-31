import { Inject, Injectable, Logger } from '@nestjs/common';

import { errorMessage } from '@/common/utils/error.utils';
import { SourceValuesService } from '@/modules/fixes/public';
import { isEnglishTitleCheckFresh } from '@/modules/ingestion/domain/english-title-check';
import { type NormalizedMedia } from '@/modules/ingestion/domain/models/normalized-media.model';
import {
  ENGLISH_TITLES_REPOSITORY,
  type IEnglishTitlesRepository,
  type StoredEnglishTitle,
} from '@/modules/ingestion/domain/repositories/english-titles.repository.interface';
import { needsEnglishTitle } from '@/modules/ingestion/domain/title-script';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { TmdbAdapter } from '@/modules/tmdb/public';

@Injectable()
export class EnglishTitleService {
  private readonly logger = new Logger(EnglishTitleService.name);

  constructor(
    @Inject(ENGLISH_TITLES_REPOSITORY)
    private readonly repository: IEnglishTitlesRepository,
    private readonly tmdbAdapter: TmdbAdapter,
    private readonly sourceValues: SourceValuesService,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async attach(media: NormalizedMedia): Promise<NormalizedMedia> {
    if (media.englishTitle || !needsEnglishTitle(media.title, media.originalTitle)) return media;
    const { tmdbId } = media.externalIds;
    try {
      const stored = await this.repository.findStoredEnglishTitle(media.type, tmdbId);
      const now = this.clock.now();
      if (stored?.englishTitle) return media;
      if (stored && (await this.isCheckFresh(stored, media.originalTitle, now))) return media;
      const englishTitle = await this.tmdbAdapter.translations.getEnglishTitle(tmdbId, media.type);
      if (stored) {
        const { mediaItemId } = stored;
        const title = { mediaItemId, type: media.type, tmdbId };
        await this.repository.saveEnglishTitle(title, englishTitle, now);
      }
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

  private async isCheckFresh(
    { mediaItemId, originalTitle, checkedAt }: StoredEnglishTitle,
    currentOriginalTitle: string | null | undefined,
    now: Date,
  ): Promise<boolean> {
    const sourceTitles = await this.sourceValues.findOriginalTitles([mediaItemId]);
    const checked = { originalTitle: sourceTitles.get(mediaItemId) ?? originalTitle, checkedAt };
    return isEnglishTitleCheckFresh(checked, currentOriginalTitle, now.getTime());
  }
}
