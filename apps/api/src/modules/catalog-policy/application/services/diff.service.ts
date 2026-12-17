/**
 * Diff Service
 *
 * Computes differences between current active policy and a prepared policy run.
 * Shows what will change in the catalog when the new policy is promoted.
 */

import { Injectable, NotFoundException, BadRequestException, Inject } from '@nestjs/common';

import { ValidationException } from '@/common/exceptions';
import { EVALUATION_RETENTION } from '@/modules/catalog-policy/domain/constants/evaluation-retention.constants';
import { DIFFABLE_RUN_STATUSES } from '@/modules/catalog-policy/domain/constants/evaluation.constants';
import { arePromotedRunEvaluationsPruned } from '@/modules/catalog-policy/domain/policies/evaluation-retention.policy';
import {
  DIFF_REPOSITORY,
  type IDiffRepository,
  CATALOG_EVALUATION_RUN_REPOSITORY,
  type ICatalogEvaluationRunRepository,
  CATALOG_POLICY_REPOSITORY,
  type ICatalogPolicyRepository,
} from '@/modules/catalog-policy/domain/repositories';
import {
  DEFAULT_DIFF_SAMPLE_SIZE,
  type DiffReport,
} from '@/modules/catalog-policy/domain/types/diff.types';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

// Re-export types and utils for backward compatibility
export {
  isDiffRegression,
  isDiffImprovement,
} from '@/modules/catalog-policy/domain/utils/diff.utils';
export { type DiffSample, type DiffReport } from '@/modules/catalog-policy/domain/types/diff.types';

@Injectable()
export class DiffService {
  constructor(
    @Inject(DIFF_REPOSITORY)
    private readonly diffRepository: IDiffRepository,
    @Inject(CATALOG_EVALUATION_RUN_REPOSITORY)
    private readonly runRepository: ICatalogEvaluationRunRepository,
    @Inject(CATALOG_POLICY_REPOSITORY)
    private readonly policyRepository: ICatalogPolicyRepository,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  /**
   * Computes diff between baseline policy and the prepared run.
   * Uses baselinePolicyVersion stored in run for consistent historical comparison.
   */
  async computeDiff(
    runId: string,
    sampleSize: number = DEFAULT_DIFF_SAMPLE_SIZE,
  ): Promise<DiffReport> {
    const run = await this.runRepository.findById(runId);
    if (!run) {
      throw new NotFoundException(`Run ${runId} not found`);
    }

    if (!DIFFABLE_RUN_STATUSES.includes(run.status as (typeof DIFFABLE_RUN_STATUSES)[number])) {
      throw new BadRequestException(
        `Run status is ${run.status}, diff only available for ${DIFFABLE_RUN_STATUSES.join(' or ')} runs`,
      );
    }

    if (
      arePromotedRunEvaluationsPruned(
        run,
        this.clock.now(),
        EVALUATION_RETENTION.PROMOTION_GRACE_DAYS,
      )
    ) {
      throw new ValidationException(
        `Run ${runId} was promoted more than ${EVALUATION_RETENTION.PROMOTION_GRACE_DAYS} days ago and its baseline evaluations are pruned`,
        { runId, promotedAt: run.promotedAt },
      );
    }

    if (run.targetPolicyVersion === null) {
      throw new BadRequestException('Run has no target policy version');
    }

    // Fallback to current active policy for legacy runs without baseline
    let currentPolicyVersion = run.baselinePolicyVersion ?? null;
    if (currentPolicyVersion === null) {
      const activePolicy = await this.policyRepository.findActive();
      currentPolicyVersion = activePolicy?.version ?? null;
    }

    const [counts, topRegressions, topImprovements, reasonBreakdown] = await Promise.all([
      this.diffRepository.computeDiffCounts(run.targetPolicyVersion, currentPolicyVersion),
      this.diffRepository.getDiffSamples(
        run.targetPolicyVersion,
        currentPolicyVersion,
        'regression',
        sampleSize,
      ),
      this.diffRepository.getDiffSamples(
        run.targetPolicyVersion,
        currentPolicyVersion,
        'improvement',
        sampleSize,
      ),
      this.diffRepository.computeReasonBreakdown(run.targetPolicyVersion, currentPolicyVersion),
    ]);

    return {
      runId,
      targetPolicyVersion: run.targetPolicyVersion,
      currentPolicyVersion,
      counts,
      topRegressions,
      topImprovements,
      reasonBreakdown,
    };
  }
}
