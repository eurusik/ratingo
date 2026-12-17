import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';

import { type JobsOptions, type Queue } from 'bullmq';

import { errorMessage } from '@/common/utils/error.utils';
import {
  CATALOG_POLICY_JOBS,
  CATALOG_POLICY_QUEUE,
  PRUNE_EVALUATIONS_JOB_ID,
  PRUNE_EVALUATIONS_JOB_OPTIONS,
} from '@/modules/catalog-policy/catalog-policy.constants';
import { EVALUATION_RETENTION } from '@/modules/catalog-policy/domain/constants/evaluation-retention.constants';

@Injectable()
export class EvaluationRetentionJobs {
  private readonly logger = new Logger(EvaluationRetentionJobs.name);

  constructor(
    @InjectQueue(CATALOG_POLICY_QUEUE)
    private readonly queue: Queue,
  ) {}

  queueOnStart(): Promise<void> {
    return this.queuePrune({ jobId: PRUNE_EVALUATIONS_JOB_ID.ON_START });
  }

  queueAfterPromotion(runId: string): Promise<void> {
    return this.queuePrune({
      jobId: PRUNE_EVALUATIONS_JOB_ID.afterPromotion(runId),
      delay: EVALUATION_RETENTION.AFTER_PROMOTION_DELAY_MS,
    });
  }

  private async queuePrune(options: JobsOptions): Promise<void> {
    try {
      await this.queue.add(
        CATALOG_POLICY_JOBS.PRUNE_EVALUATIONS,
        {},
        { ...PRUNE_EVALUATIONS_JOB_OPTIONS, ...options },
      );
    } catch (error) {
      this.logger.warn({
        message: 'catalog_policy.evaluations_prune.enqueue_failed',
        jobId: options.jobId,
        reason: errorMessage(error),
      });
    }
  }
}
