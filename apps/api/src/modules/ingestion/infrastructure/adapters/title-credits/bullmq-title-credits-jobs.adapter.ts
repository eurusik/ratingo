import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';

import { Queue } from 'bullmq';

import { MS_PER_MINUTE } from '@/common/constants';
import { chunksOf } from '@/common/utils/array.utils';
import {
  TITLE_CREDITS_BACKFILL_ENQUEUE_CHUNK_SIZE,
  TITLE_CREDITS_BACKFILL_JOB_PRIORITY,
  TITLE_CREDITS_BACKFILL_START_DELAY_MINUTES,
  TITLE_CREDITS_BACKFILL_VERSION,
} from '@/modules/ingestion/domain/constants/title-credits.constants';
import {
  buildTitleCreditsBackfillJobId,
  buildTitleCreditsBackfillRefreshJobId,
} from '@/modules/ingestion/domain/job-ids';
import { type ITitleCreditsJobQueuePort } from '@/modules/ingestion/domain/ports/title-credits-job-queue.port';
import {
  type BackfillTitleCreditsJobData,
  IngestionJob,
  type RefreshTitleCreditsJobData,
  TITLE_CREDITS_QUEUE,
} from '@/modules/shared/contracts';

@Injectable()
export class BullMqTitleCreditsJobsAdapter implements ITitleCreditsJobQueuePort {
  constructor(
    @InjectQueue(TITLE_CREDITS_QUEUE)
    private readonly queue: Queue,
  ) {}

  async enqueueBackfillRefreshes(mediaItemIds: readonly string[]): Promise<void> {
    for (const chunk of chunksOf(mediaItemIds, TITLE_CREDITS_BACKFILL_ENQUEUE_CHUNK_SIZE)) {
      await this.queue.addBulk(
        chunk.map((mediaItemId) => ({
          name: IngestionJob.REFRESH_TITLE_CREDITS,
          data: { mediaItemId } satisfies RefreshTitleCreditsJobData,
          opts: {
            jobId: buildTitleCreditsBackfillRefreshJobId(
              mediaItemId,
              TITLE_CREDITS_BACKFILL_VERSION,
            ),
            priority: TITLE_CREDITS_BACKFILL_JOB_PRIORITY,
          },
        })),
      );
    }
  }

  async scheduleBackfill(): Promise<void> {
    const jobId = buildTitleCreditsBackfillJobId(TITLE_CREDITS_BACKFILL_VERSION);
    await this.removeFailedBackfill(jobId);
    await this.queue.add(
      IngestionJob.BACKFILL_TITLE_CREDITS,
      {} satisfies BackfillTitleCreditsJobData,
      {
        jobId,
        removeOnComplete: false,
        delay: TITLE_CREDITS_BACKFILL_START_DELAY_MINUTES * MS_PER_MINUTE,
      },
    );
  }

  private async removeFailedBackfill(jobId: string): Promise<void> {
    const retained = await this.queue.getJob(jobId);
    if (retained !== undefined && (await retained.isFailed())) {
      await retained.remove();
    }
  }
}
