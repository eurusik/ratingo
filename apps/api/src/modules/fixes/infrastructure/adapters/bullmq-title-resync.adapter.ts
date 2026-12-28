import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { type Queue } from 'bullmq';

import { MS_PER_MINUTE } from '@/common/constants';
import { MediaType } from '@/common/enums/media-type.enum';
import { errorMessage } from '@/common/utils/error.utils';
import { type TitleIdentity } from '@/modules/fixes/domain/entities/title-identity.entity';
import { type ITitleResyncPort } from '@/modules/fixes/domain/ports/title-resync.port';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { INGESTION_QUEUE, IngestionJob, type SyncMediaJobData } from '@/modules/shared/contracts';

const RESYNC_DELAY_MS = MS_PER_MINUTE;

@Injectable()
export class BullMqTitleResyncAdapter implements ITitleResyncPort {
  private readonly logger = new Logger(BullMqTitleResyncAdapter.name);

  constructor(
    @InjectQueue(INGESTION_QUEUE)
    private readonly queue: Queue,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async requestResync({ type, tmdbId }: TitleIdentity): Promise<void> {
    try {
      await this.queue.add(
        type === MediaType.MOVIE ? IngestionJob.SYNC_MOVIE : IngestionJob.SYNC_SHOW,
        { tmdbId } satisfies SyncMediaJobData,
        {
          jobId: `freed_${type}_${tmdbId}_${this.clock.now().getTime()}`,
          delay: RESYNC_DELAY_MS,
        },
      );
    } catch (error) {
      this.logger.warn(
        `Failed to queue a sync for freed texts of ${type} ${tmdbId}: ${errorMessage(error)}`,
      );
    }
  }
}
