import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';

import { Queue } from 'bullmq';

import { formatUtcDayId } from '@/common/utils/date.util';
import { type ITitleCreditsRefreshQueuePort } from '@/modules/catalog/domain/ports/title-credits-refresh-queue.port';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import {
  IngestionJob,
  type RefreshTitleCreditsJobData,
  TITLE_CREDITS_QUEUE,
} from '@/modules/shared/contracts';

@Injectable()
export class BullMqTitleCreditsRefreshAdapter implements ITitleCreditsRefreshQueuePort {
  constructor(
    @InjectQueue(TITLE_CREDITS_QUEUE)
    private readonly queue: Queue,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async enqueueOnView(mediaItemId: string): Promise<void> {
    const day = formatUtcDayId(this.clock.now());
    await this.queue.add(
      IngestionJob.REFRESH_TITLE_CREDITS,
      { mediaItemId } satisfies RefreshTitleCreditsJobData,
      { jobId: `${IngestionJob.REFRESH_TITLE_CREDITS}_${mediaItemId}_${day}` },
    );
  }
}
