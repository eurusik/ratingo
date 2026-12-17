import { Injectable } from '@nestjs/common';

import { type Counter, metrics } from '@opentelemetry/api';

import {
  CREDITS_STUB_SHADOW_OUTCOME,
  type CreditsStubShadowOutcome,
} from '@/modules/catalog/domain/constants/credits-stub-shadow.constants';
import { type ICreditsStubShadowMetrics } from '@/modules/catalog/domain/ports/credits-stub-shadow-metrics.port';
import { CATALOG_CREDITS_STUB_SHADOW_METRIC, METER_NAME } from '@/telemetry/telemetry.constants';

@Injectable()
export class OtelCreditsStubShadowMetricsAdapter implements ICreditsStubShadowMetrics {
  private readonly counter: Counter = metrics
    .getMeter(METER_NAME)
    .createCounter(CATALOG_CREDITS_STUB_SHADOW_METRIC, {
      description:
        'Sampled title cast and crew reads compared with the same people served without stub rows, by outcome: match, the first differing field (name, profile_path, is_stub), or failed',
    });

  constructor() {
    for (const outcome of Object.values(CREDITS_STUB_SHADOW_OUTCOME)) {
      this.counter.add(0, { outcome });
    }
  }

  record(outcome: CreditsStubShadowOutcome): void {
    this.counter.add(1, { outcome });
  }
}
