import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';

import { type Job } from 'bullmq';

import { MediaType } from '@/common/enums/media-type.enum';
import { ValidationException } from '@/common/exceptions';
import { WithJobLogContext } from '@/common/logging/with-job-log-context.decorator';
import { errorMessage } from '@/common/utils/error.utils';
import { WORKER_CONFIG } from '@/config/queue.config';
import {
  IngestionJob,
  type RefreshTitleJobData,
  type RefreshTitleJobResult,
  TITLE_REFRESH_QUEUE,
} from '@/modules/shared/contracts';

import { TitleRefreshPipeline } from '../pipelines/title-refresh.pipeline';

function isRefreshTitleJobData(data: unknown): data is RefreshTitleJobData {
  const { type, tmdbId } = (data ?? {}) as Partial<RefreshTitleJobData>;
  return (type === MediaType.MOVIE || type === MediaType.SHOW) && typeof tmdbId === 'number';
}

@Processor(TITLE_REFRESH_QUEUE, {
  concurrency: 1,
  lockDuration: WORKER_CONFIG.titleRefresh.lockDuration,
})
export class TitleRefreshWorker extends WorkerHost {
  private readonly logger = new Logger(TitleRefreshWorker.name);

  constructor(private readonly refreshPipeline: TitleRefreshPipeline) {
    super();
  }

  @WithJobLogContext(TITLE_REFRESH_QUEUE)
  async process(job: Job<unknown>): Promise<RefreshTitleJobResult> {
    try {
      const result = await this.refresh(job);
      this.logger.log({ message: 'ingestion.title_refresh.finished', jobId: job.id, ...result });
      return result;
    } catch (error) {
      this.logger.error({
        message: 'ingestion.title_refresh.failed',
        jobId: job.id,
        reason: errorMessage(error),
      });
      throw error;
    }
  }

  private refresh({ id, name, data }: Job<unknown>): Promise<RefreshTitleJobResult> {
    if (name !== String(IngestionJob.REFRESH_TITLE))
      throw new ValidationException(`Unknown job ${name}`);
    if (!isRefreshTitleJobData(data)) throw new ValidationException('type or tmdbId is missing');
    return this.refreshPipeline.refresh(data, id);
  }
}
