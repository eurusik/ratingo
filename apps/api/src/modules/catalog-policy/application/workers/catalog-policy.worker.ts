/**
 * Catalog Policy Worker
 *
 * Thin router that delegates job processing to specialized handlers.
 * Each job type has its own handler with single responsibility.
 */

import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';

import { type Job } from 'bullmq';

import { WithJobLogContext } from '@/common/logging/with-job-log-context.decorator';
import { toError } from '@/common/utils/error.utils';
import { WORKER_CONFIG } from '@/config/queue.config';
import {
  CATALOG_POLICY_QUEUE,
  CATALOG_POLICY_JOBS,
} from '@/modules/catalog-policy/catalog-policy.constants';

import { EvaluationRetentionService } from '../services/evaluation-retention.service';

import { ReEvaluateAllHandler, EvaluateItemHandler, WatchdogHandler } from './handlers';
import type { ReEvaluateAllPayload, EvaluateCatalogItemPayload } from './types/job-payloads';

@Processor(CATALOG_POLICY_QUEUE, {
  concurrency: 1,
  lockDuration: WORKER_CONFIG.catalogPolicy.lockDuration,
})
export class CatalogPolicyWorker extends WorkerHost {
  private readonly logger = new Logger(CatalogPolicyWorker.name);

  constructor(
    private readonly reEvaluateAllHandler: ReEvaluateAllHandler,
    private readonly evaluateItemHandler: EvaluateItemHandler,
    private readonly watchdogHandler: WatchdogHandler,
    private readonly evaluationRetention: EvaluationRetentionService,
  ) {
    super();
  }

  /**
   * Routes jobs to appropriate handlers.
   */
  @WithJobLogContext(CATALOG_POLICY_QUEUE)
  async process(job: Job): Promise<void> {
    this.logger.debug(`Processing job ${job.id} of type ${job.name}`);

    try {
      switch (job.name) {
        case CATALOG_POLICY_JOBS.RE_EVALUATE_ALL:
          await this.reEvaluateAllHandler.handle(job.data as ReEvaluateAllPayload);
          break;

        case CATALOG_POLICY_JOBS.EVALUATE_CATALOG_ITEM:
          await this.evaluateItemHandler.handle(job.data as EvaluateCatalogItemPayload, {
            isFinalAttempt: this.isFinalAttempt(job),
          });
          break;

        case CATALOG_POLICY_JOBS.WATCHDOG:
          await this.watchdogHandler.handle();
          break;

        case CATALOG_POLICY_JOBS.PRUNE_EVALUATIONS:
          await this.evaluationRetention.prune();
          break;

        default:
          this.logger.warn(`Unknown job type: ${job.name}`);
      }
    } catch (error) {
      const err = toError(error);
      this.logger.error(`Job ${job.id} failed: ${err.message}`, err.stack);
      throw error;
    }
  }

  /**
   * Whether BullMQ will not retry this job after the current attempt fails.
   * `attemptsMade` counts previously failed attempts, so the current one is attemptsMade + 1.
   */
  private isFinalAttempt(job: Job): boolean {
    const maxAttempts = job.opts.attempts ?? 1;
    return job.attemptsMade + 1 >= maxAttempts;
  }
}
