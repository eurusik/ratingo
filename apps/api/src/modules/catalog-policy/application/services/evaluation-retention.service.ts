import { Inject, Injectable, Logger } from '@nestjs/common';

import { errorMessage } from '@/common/utils/error.utils';
import { EVALUATION_RETENTION } from '@/modules/catalog-policy/domain/constants/evaluation-retention.constants';
import { RUN_CANCELLATION_REASON } from '@/modules/catalog-policy/domain/constants/evaluation.constants';
import {
  type EvaluationRetentionPlan,
  planEvaluationRetention,
  RUN_STATUSES_HOLDING_VERSIONS,
} from '@/modules/catalog-policy/domain/policies/evaluation-retention.policy';
import {
  EVALUATION_RETENTION_METRICS_PORT,
  type IEvaluationRetentionMetrics,
} from '@/modules/catalog-policy/domain/ports/evaluation-retention-metrics.port';
import {
  CATALOG_EVALUATION_RUN_REPOSITORY,
  CATALOG_POLICY_REPOSITORY,
  type ICatalogEvaluationRunRepository,
  type ICatalogPolicyRepository,
  type IMediaCatalogEvaluationRepository,
  MEDIA_CATALOG_EVALUATION_REPOSITORY,
} from '@/modules/catalog-policy/domain/repositories';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

@Injectable()
export class EvaluationRetentionService {
  private readonly logger = new Logger(EvaluationRetentionService.name);

  constructor(
    @Inject(CATALOG_POLICY_REPOSITORY)
    private readonly policies: ICatalogPolicyRepository,
    @Inject(CATALOG_EVALUATION_RUN_REPOSITORY)
    private readonly runs: ICatalogEvaluationRunRepository,
    @Inject(MEDIA_CATALOG_EVALUATION_REPOSITORY)
    private readonly evaluations: IMediaCatalogEvaluationRepository,
    @Inject(EVALUATION_RETENTION_METRICS_PORT)
    private readonly metrics: IEvaluationRetentionMetrics,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async prune(): Promise<void> {
    const initial = await this.plan();
    if (initial === null) {
      this.logger.log({
        message: 'catalog_policy.evaluations_prune.skipped',
        reason: 'no_active_policy',
      });
      return;
    }
    const cancelledRunIds = await this.cancelSupersededRuns(initial);
    const deleted = await this.deleteInBatches();
    this.logger.log({
      message: 'catalog_policy.evaluations_pruned',
      deleted,
      cancelledRuns: cancelledRunIds.length,
      cancelledRunIds: cancelledRunIds.join(','),
    });
  }

  private async plan(): Promise<EvaluationRetentionPlan | null> {
    const active = await this.policies.findActive();
    if (active === null) {
      return null;
    }
    return planEvaluationRetention({
      activeVersion: active.version,
      runs: await this.runs.findByStatuses(RUN_STATUSES_HOLDING_VERSIONS),
      now: this.clock.now(),
      promotionGraceDays: EVALUATION_RETENTION.PROMOTION_GRACE_DAYS,
    });
  }

  private async cancelSupersededRuns({
    activeVersion,
    supersededRunIds,
  }: EvaluationRetentionPlan): Promise<string[]> {
    const timestamp = this.clock.now().toISOString();
    const cancelled: string[] = [];
    for (const runId of supersededRunIds) {
      const wasCancelled = await this.runs.cancelSuperseded(runId, {
        type: RUN_CANCELLATION_REASON.SUPERSEDED_BY_ACTIVE_POLICY,
        activePolicyVersion: activeVersion,
        timestamp,
      });
      if (wasCancelled) {
        cancelled.push(runId);
      }
    }
    if (cancelled.length > 0) {
      this.metrics.recordSupersededRuns(cancelled.length);
    }
    return cancelled;
  }

  private async deleteInBatches(): Promise<number> {
    let deleted = 0;
    try {
      for (const version of await this.evaluations.listPolicyVersions()) {
        deleted += await this.deleteVersion(version);
      }
      return deleted;
    } catch (error) {
      this.logger.warn({
        message: 'catalog_policy.evaluations_prune.failed',
        deleted,
        reason: errorMessage(error),
      });
      throw error;
    }
  }

  private async deleteVersion(version: number): Promise<number> {
    let deleted = 0;
    let batch = Number.POSITIVE_INFINITY;
    while (batch > 0 && (await this.isDeletable(version))) {
      batch = await this.evaluations.deleteVersionBatch(
        version,
        EVALUATION_RETENTION.DELETE_BATCH_SIZE,
      );
      deleted += batch;
      if (batch > 0) {
        this.metrics.recordPruned(batch);
      }
    }
    return deleted;
  }

  private async isDeletable(version: number): Promise<boolean> {
    const plan = await this.plan();
    return plan !== null && !plan.keepVersions.includes(version);
  }
}
