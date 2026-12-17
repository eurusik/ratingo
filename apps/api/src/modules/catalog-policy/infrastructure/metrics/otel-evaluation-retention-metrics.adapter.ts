import { Injectable } from '@nestjs/common';

import { type Counter, metrics } from '@opentelemetry/api';

import { type IEvaluationRetentionMetrics } from '@/modules/catalog-policy/domain/ports/evaluation-retention-metrics.port';
import {
  CATALOG_POLICY_EVALUATIONS_PRUNED_METRIC,
  CATALOG_POLICY_RUNS_SUPERSEDED_METRIC,
  METER_NAME,
} from '@/telemetry/telemetry.constants';

@Injectable()
export class OtelEvaluationRetentionMetricsAdapter implements IEvaluationRetentionMetrics {
  private readonly pruned: Counter = metrics
    .getMeter(METER_NAME)
    .createCounter(CATALOG_POLICY_EVALUATIONS_PRUNED_METRIC, {
      description:
        'Catalog evaluations of policy versions outside retention (not active, not used by an open or recently promoted run) deleted by prune-evaluations',
    });

  private readonly superseded: Counter = metrics
    .getMeter(METER_NAME)
    .createCounter(CATALOG_POLICY_RUNS_SUPERSEDED_METRIC, {
      description:
        'Prepared runs of a policy older than the active one, prepared before it was promoted, cancelled by prune-evaluations',
    });

  constructor() {
    this.pruned.add(0);
    this.superseded.add(0);
  }

  recordPruned(evaluations: number): void {
    this.pruned.add(evaluations);
  }

  recordSupersededRuns(runs: number): void {
    this.superseded.add(runs);
  }
}
