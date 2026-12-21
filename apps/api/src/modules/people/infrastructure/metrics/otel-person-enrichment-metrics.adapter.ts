import { Injectable } from '@nestjs/common';

import { type Counter, metrics } from '@opentelemetry/api';

import {
  PERSON_ENRICHMENT_OUTCOME,
  type PersonEnrichmentOutcome,
} from '@/modules/people/domain/constants/person-tmdb-budget.constants';
import { type IPersonEnrichmentMetrics } from '@/modules/people/domain/ports/person-enrichment-metrics.port';
import { METER_NAME, PEOPLE_ENRICHMENT_METRIC } from '@/telemetry/telemetry.constants';

@Injectable()
export class OtelPersonEnrichmentMetricsAdapter implements IPersonEnrichmentMetrics {
  private readonly views: Counter = metrics
    .getMeter(METER_NAME)
    .createCounter(PEOPLE_ENRICHMENT_METRIC, {
      description:
        'Views of person pages that needed TMDB data, by outcome: synced, gone, failed, not tried because of the TMDB budget (over_budget, paused, budget_unavailable), not tried because the visitor was an AI training crawler or another non-search bot (bot_skipped), or not tried because the client address used its per-minute budget (ip_over_budget)',
    });

  constructor() {
    for (const outcome of Object.values(PERSON_ENRICHMENT_OUTCOME)) {
      this.views.add(0, { outcome });
    }
  }

  record(outcome: PersonEnrichmentOutcome): void {
    this.views.add(1, { outcome });
  }
}
