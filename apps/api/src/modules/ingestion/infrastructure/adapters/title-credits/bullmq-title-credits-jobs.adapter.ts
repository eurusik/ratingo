import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';

import { Queue } from 'bullmq';

import { chunksOf } from '@/common/utils/array.utils';
import { formatUtcDayId } from '@/common/utils/date.util';
import { TITLE_CREDITS_BACKFILL_ENQUEUE_CHUNK_SIZE } from '@/modules/ingestion/domain/constants/title-credits.constants';
import { buildTitleCreditsRefreshJobId } from '@/modules/ingestion/domain/job-ids';
import { type ITitleCreditsJobQueuePort } from '@/modules/ingestion/domain/ports/title-credits-job-queue.port';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import {
  IngestionJob,
  type RefreshTitleCreditsJobData,
  TITLE_CREDITS_QUEUE,
} from '@/modules/shared/contracts';

const PENDING_JOB_STATES = ['waiting', 'prioritized', 'delayed', 'active'] as const;

@Injectable()
export class BullMqTitleCreditsJobsAdapter implements ITitleCreditsJobQueuePort {
  constructor(
    @InjectQueue(TITLE_CREDITS_QUEUE)
    private readonly queue: Queue,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async enqueueRefreshes(mediaItemIds: readonly string[]): Promise<void> {
    const day = formatUtcDayId(this.clock.now());
    for (const chunk of chunksOf(mediaItemIds, TITLE_CREDITS_BACKFILL_ENQUEUE_CHUNK_SIZE)) {
      await this.queue.addBulk(
        chunk.map((mediaItemId) => ({
          name: IngestionJob.REFRESH_TITLE_CREDITS,
          data: { mediaItemId } satisfies RefreshTitleCreditsJobData,
          opts: { jobId: buildTitleCreditsRefreshJobId(mediaItemId, day) },
        })),
      );
    }
  }

  async countPendingRefreshes(): Promise<number> {
    const counts = await this.queue.getJobCounts(...PENDING_JOB_STATES);
    return PENDING_JOB_STATES.reduce((total, state) => total + (counts[state] ?? 0), 0);
  }
}
