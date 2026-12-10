import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';

import { type Job } from 'bullmq';

import { WithJobLogContext } from '@/common/logging/with-job-log-context.decorator';
import { errorMessage } from '@/common/utils/error.utils';
import { WORKER_CONFIG } from '@/config/queue.config';
import { TITLE_CREDITS_WORKER_CONCURRENCY } from '@/modules/ingestion/ingestion.constants';
import {
  IngestionJob,
  type RefreshTitleCreditsJobData,
  TITLE_CREDITS_QUEUE,
} from '@/modules/shared/contracts';

import { TitleCreditsBackfillPipeline } from '../pipelines/title-credits-backfill.pipeline';
import { TitleCreditsRefreshPipeline } from '../pipelines/title-credits-refresh.pipeline';

function isRefreshTitleCreditsJobData(data: unknown): data is RefreshTitleCreditsJobData {
  const { mediaItemId } = (data ?? {}) as Partial<RefreshTitleCreditsJobData>;
  return typeof mediaItemId === 'string' && mediaItemId.length > 0;
}

@Processor(TITLE_CREDITS_QUEUE, {
  concurrency: TITLE_CREDITS_WORKER_CONCURRENCY,
  lockDuration: WORKER_CONFIG.titleCredits.lockDuration,
  limiter: WORKER_CONFIG.titleCredits.limiter,
})
export class TitleCreditsWorker extends WorkerHost {
  private readonly logger = new Logger(TitleCreditsWorker.name);

  constructor(
    private readonly refreshPipeline: TitleCreditsRefreshPipeline,
    private readonly backfillPipeline: TitleCreditsBackfillPipeline,
  ) {
    super();
  }

  @WithJobLogContext(TITLE_CREDITS_QUEUE)
  async process(job: Job<unknown>): Promise<unknown> {
    try {
      return await this.route(job);
    } catch (error) {
      this.logFailure(job, error);
      throw error;
    }
  }

  private async route(job: Job<unknown>): Promise<unknown> {
    switch (job.name) {
      case IngestionJob.REFRESH_TITLE_CREDITS:
        return this.refresh(job.data);
      case IngestionJob.BACKFILL_TITLE_CREDITS:
        return this.backfillPipeline.dispatch();
      default:
        this.logger.warn({ message: 'ingestion.title_credits.unknown_job', jobName: job.name });
        return null;
    }
  }

  private async refresh(data: unknown): Promise<unknown> {
    if (!isRefreshTitleCreditsJobData(data)) {
      this.logger.warn({
        message: 'ingestion.title_credits.malformed_job',
        reason: 'mediaItemId is missing',
      });
      return null;
    }
    const result = await this.refreshPipeline.refresh(data.mediaItemId);
    this.logger.debug({
      message: 'ingestion.title_credits.refreshed',
      mediaItemId: data.mediaItemId,
      ...result,
    });
    return result;
  }

  private logFailure(job: Job<unknown>, error: unknown): void {
    const lastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    const record = {
      message: 'ingestion.title_credits.job_failed',
      jobName: job.name,
      mediaItemId: isRefreshTitleCreditsJobData(job.data) ? job.data.mediaItemId : undefined,
      attempt: job.attemptsMade + 1,
      reason: errorMessage(error),
    };
    if (lastAttempt) {
      this.logger.error(record);
    } else {
      this.logger.warn(record);
    }
  }
}
