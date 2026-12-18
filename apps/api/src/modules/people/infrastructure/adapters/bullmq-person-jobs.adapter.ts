import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';

import { Queue } from 'bullmq';

import { MS_PER_MINUTE } from '@/common/constants';
import { chunksOf } from '@/common/utils/array.utils';
import { formatUtcDayId } from '@/common/utils/date.util';
import { PERSON_STUB_BACKFILL_START_DELAY_MINUTES } from '@/modules/people/domain/constants/person-sync.constants';
import {
  type IPersonJobQueuePort,
  type PersonDocBackfillJobData,
} from '@/modules/people/domain/ports/person-job-queue.port';
import {
  PERSON_SYNC_REASON,
  type IPersonSyncQueuePort,
  type PersonSyncReason,
  type SyncPersonJobData,
} from '@/modules/people/domain/ports/person-sync-queue.port';
import {
  buildPersonDocBackfillJobId,
  buildPersonStubBackfillJobId,
  buildSyncPersonJobId,
} from '@/modules/people/domain/utils/person-job-ids';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { BACKFILL_QUEUE, IngestionJob } from '@/modules/shared/contracts';

const BULK_ADD_CHUNK_SIZE = 500;

@Injectable()
export class BullMqPersonJobsAdapter implements IPersonSyncQueuePort, IPersonJobQueuePort {
  constructor(
    @InjectQueue(BACKFILL_QUEUE)
    private readonly queue: Queue,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async enqueueSync(tmdbId: number, reason: PersonSyncReason): Promise<void> {
    const jobId = buildSyncPersonJobId(tmdbId, reason, formatUtcDayId(this.clock.now()));
    await this.removeFailedJob(jobId);
    await this.queue.add(IngestionJob.SYNC_PERSON, { tmdbId, reason } satisfies SyncPersonJobData, {
      jobId,
    });
  }

  async enqueueScheduledSyncs(tmdbIds: readonly number[]): Promise<void> {
    const day = formatUtcDayId(this.clock.now());
    for (const chunk of chunksOf(tmdbIds, BULK_ADD_CHUNK_SIZE)) {
      await this.queue.addBulk(
        chunk.map((tmdbId) => ({
          name: IngestionJob.SYNC_PERSON,
          data: { tmdbId, reason: PERSON_SYNC_REASON.SCHEDULED } satisfies SyncPersonJobData,
          opts: { jobId: buildSyncPersonJobId(tmdbId, PERSON_SYNC_REASON.SCHEDULED, day) },
        })),
      );
    }
  }

  async enqueueStubBackfill(): Promise<void> {
    await this.enqueueOneTimeBackfill(
      IngestionJob.BACKFILL_PERSON_STUBS,
      buildPersonStubBackfillJobId(),
      {},
    );
  }

  async enqueueDocumentBackfill(): Promise<void> {
    await this.enqueueOneTimeBackfill(
      IngestionJob.BACKFILL_PERSON_DOCS,
      buildPersonDocBackfillJobId(),
      {} satisfies PersonDocBackfillJobData,
    );
  }

  private async enqueueOneTimeBackfill<Data extends object>(
    name: IngestionJob,
    jobId: string,
    data: Data,
  ): Promise<void> {
    const carriedData = await this.removeBackfillThatDidNotRun(jobId);
    await this.queue.add(
      name,
      { ...data, ...carriedData },
      {
        jobId,
        removeOnComplete: false,
        delay: PERSON_STUB_BACKFILL_START_DELAY_MINUTES * MS_PER_MINUTE,
      },
    );
  }

  private async removeBackfillThatDidNotRun(jobId: string): Promise<object> {
    const retained = await this.queue.getJob(jobId);
    if (retained === undefined) {
      return {};
    }
    const completedWithoutResult = (await retained.isCompleted()) && retained.returnvalue == null;
    const failed = await retained.isFailed();
    if (completedWithoutResult || failed) {
      await retained.remove();
    }
    return failed ? { ...(retained.data as object) } : {};
  }

  private async removeFailedJob(jobId: string): Promise<void> {
    const retained = await this.queue.getJob(jobId);
    if (retained !== undefined && (await retained.isFailed())) {
      await retained.remove();
    }
  }
}
