import { Inject, Injectable, Logger } from '@nestjs/common';

import { MediaType } from '@/common/enums/media-type.enum';
import { errorMessage } from '@/common/utils/error.utils';
import { type ITitleStillsStore, TITLE_STILLS_REPOSITORY } from '@/modules/catalog/public';
import { type PairedTmdbSeasons } from '@/modules/ingestion/domain/models/episode-sources.model';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { type NormalizedMedia, type TitleStill } from '@/modules/shared/contracts';

import { ShowStillsService } from './show-stills.service';

@Injectable()
export class TitleStillsSyncService {
  private readonly logger = new Logger(TitleStillsSyncService.name);

  constructor(
    @Inject(TITLE_STILLS_REPOSITORY)
    private readonly titleStills: ITitleStillsStore,
    private readonly showStills: ShowStillsService,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async saveFetched(
    media: NormalizedMedia,
    mediaItemId: string | undefined,
    tmdbSeasons: PairedTmdbSeasons | null,
  ): Promise<void> {
    if (mediaItemId === undefined) return;
    const {
      type,
      externalIds: { tmdbId },
    } = media;
    try {
      const stills =
        type === MediaType.MOVIE ? media.stills : await this.collectShowStills(tmdbId, tmdbSeasons);
      if (stills === undefined) return;
      await this.titleStills.save({ mediaItemId, tmdbId, type }, stills, this.clock.now());
    } catch (error) {
      this.logger.warn({
        message: 'ingestion.title_stills.not_saved',
        mediaItemId,
        tmdbId,
        type,
        reason: errorMessage(error),
      });
    }
  }

  private async collectShowStills(
    tmdbId: number,
    tmdbSeasons: PairedTmdbSeasons | null,
  ): Promise<TitleStill[]> {
    return tmdbSeasons
      ? this.showStills.collect(tmdbId, tmdbSeasons)
      : this.showStills.fetch(tmdbId);
  }
}
