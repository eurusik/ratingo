import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';

import { Job, Queue } from 'bullmq';

import { MediaType } from '@/common/enums/media-type.enum';
import {
  mapBullStateToJobStatus,
  jobFailureReason,
  jobTmdbId,
} from '@/common/infrastructure/bullmq/job-status-mapper';
import {
  IImportJobPort,
  IMPORT_JOB_STATE,
  type ImportJobState,
  JobStatusResult,
  QueuedJob,
} from '@/modules/catalog/domain/ports/import-job.port';
import { INGESTION_QUEUE, IngestionJob, type SyncMediaJobData } from '@/modules/shared/contracts';

/**
 * Maps MediaType to corresponding IngestionJob.
 */
const MEDIA_TYPE_TO_JOB: Record<MediaType, IngestionJob> = {
  [MediaType.MOVIE]: IngestionJob.SYNC_MOVIE,
  [MediaType.SHOW]: IngestionJob.SYNC_SHOW,
};

/**
 * BullMQ states in which a job is still pending or running.
 * Completed/failed jobs may be retained in Redis (removeOnComplete/removeOnFail counts)
 * but must not block a new import with the same deterministic jobId.
 */
const ACTIVE_JOB_STATES: ReadonlySet<string> = new Set([
  'waiting',
  'active',
  'delayed',
  'prioritized',
  'waiting-children',
]);

const AHEAD_OF_BATCH_SYNCS = { lifo: true } as const;

/**
 * BullMQ implementation of IImportJobPort.
 * Encapsulates all BullMQ-specific logic for import job operations.
 */
@Injectable()
export class BullMQImportJobAdapter implements IImportJobPort {
  constructor(
    @InjectQueue(INGESTION_QUEUE)
    private readonly queue: Queue,
  ) {}

  async queueImport(tmdbId: number, type: MediaType): Promise<QueuedJob> {
    const jobName = MEDIA_TYPE_TO_JOB[type];
    const jobId = this.buildJobId(jobName, tmdbId);

    // BullMQ ignores queue.add() when a job with the same jobId still exists (even if finished).
    // Drop retained completed/failed jobs first so a re-import is actually enqueued.
    const existing = await this.queue.getJob(jobId);
    if (existing) {
      if (await this.isActive(existing)) {
        return { jobId, deduplicated: true };
      }
      try {
        await existing.remove();
      } catch {
        // Job was locked/picked up concurrently - it is still in flight, so don't re-add.
        return { jobId, deduplicated: true };
      }
    }

    const data: SyncMediaJobData = { tmdbId, userRequested: true };
    const job = await this.queue.add(jobName, data, { jobId, ...AHEAD_OF_BATCH_SYNCS });
    return { jobId: job.id!, deduplicated: false };
  }

  async hasActiveJob(tmdbId: number, type: MediaType): Promise<string | null> {
    const jobName = MEDIA_TYPE_TO_JOB[type];
    const jobId = this.buildJobId(jobName, tmdbId);
    const job = await this.queue.getJob(jobId);
    if (!job) return null;
    return (await this.isActive(job)) ? jobId : null;
  }

  async getImportJobState(tmdbId: number, type: MediaType): Promise<ImportJobState> {
    const job = await this.queue.getJob(this.buildJobId(MEDIA_TYPE_TO_JOB[type], tmdbId));
    if (!job) return IMPORT_JOB_STATE.NONE;
    const state = await job.getState();
    if (ACTIVE_JOB_STATES.has(state)) return IMPORT_JOB_STATE.ACTIVE;
    return state === 'failed' ? IMPORT_JOB_STATE.FAILED : IMPORT_JOB_STATE.NONE;
  }

  async getJobStatus(jobId: string): Promise<JobStatusResult | null> {
    const job = await this.queue.getJob(jobId);
    if (!job) {
      return null;
    }

    const state = await job.getState();
    const status = mapBullStateToJobStatus(state, job.finishedOn);

    return {
      status,
      errorMessage: jobFailureReason(job),
      tmdbId: jobTmdbId(job),
      type: this.parseTypeFromJobId(jobId),
    };
  }

  isValidImportJobId(jobId: string): boolean {
    return (
      jobId.startsWith(`${IngestionJob.SYNC_MOVIE}_`) ||
      jobId.startsWith(`${IngestionJob.SYNC_SHOW}_`)
    );
  }

  private async isActive(job: Job): Promise<boolean> {
    return ACTIVE_JOB_STATES.has(await job.getState());
  }

  /** Import job ids are `${SYNC_MOVIE|SYNC_SHOW}_${tmdbId}` (validated by isValidImportJobId). */
  private parseTypeFromJobId(jobId: string): MediaType {
    return jobId.startsWith(`${IngestionJob.SYNC_SHOW}_`) ? MediaType.SHOW : MediaType.MOVIE;
  }

  private buildJobId(jobName: IngestionJob, tmdbId: number): string {
    return `${jobName}_${tmdbId}`;
  }
}
