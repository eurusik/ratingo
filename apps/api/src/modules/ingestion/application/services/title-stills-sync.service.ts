import { Inject, Injectable, Logger } from '@nestjs/common';

import { errorMessage } from '@/common/utils/error.utils';
import { type ITitleStillsStore, TITLE_STILLS_REPOSITORY } from '@/modules/catalog/public';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { type NormalizedMedia } from '@/modules/shared/contracts';

@Injectable()
export class TitleStillsSyncService {
  private readonly logger = new Logger(TitleStillsSyncService.name);

  constructor(
    @Inject(TITLE_STILLS_REPOSITORY)
    private readonly titleStills: ITitleStillsStore,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async saveFetched(
    { stills, type, externalIds: { tmdbId } }: NormalizedMedia,
    mediaItemId: string | undefined,
  ): Promise<void> {
    if (stills === undefined || mediaItemId === undefined) return;
    try {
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
}
