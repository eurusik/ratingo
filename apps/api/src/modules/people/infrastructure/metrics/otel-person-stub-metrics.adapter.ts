import { Injectable } from '@nestjs/common';

import { type Counter, metrics } from '@opentelemetry/api';

import {
  PERSON_STUB_SHADOW_OUTCOME,
  type PersonStubShadowOutcome,
} from '@/modules/people/domain/constants/person-stub.constants';
import { type IPersonStubMetrics } from '@/modules/people/domain/ports/person-stub-metrics.port';
import {
  METER_NAME,
  PEOPLE_STUB_CLEANUP_METRIC,
  PEOPLE_STUB_SHADOW_METRIC,
} from '@/telemetry/telemetry.constants';

@Injectable()
export class OtelPersonStubMetricsAdapter implements IPersonStubMetrics {
  private readonly shadow: Counter = metrics
    .getMeter(METER_NAME)
    .createCounter(PEOPLE_STUB_SHADOW_METRIC, {
      description:
        'Sampled views of a person page served from a stub row, compared with the name and photo the title credits give without that row, by outcome: match, missing (no credit row), name, profile_path, failed',
    });

  private readonly cleanup: Counter = metrics
    .getMeter(METER_NAME)
    .createCounter(PEOPLE_STUB_CLEANUP_METRIC, {
      description:
        'Stub people rows deleted by the opt-in stub cleanup of cleanup-person-credits (PEOPLE_STUB_CLEANUP)',
    });

  constructor() {
    for (const outcome of Object.values(PERSON_STUB_SHADOW_OUTCOME)) {
      this.shadow.add(0, { outcome });
    }
    this.cleanup.add(0);
  }

  recordShadow(outcome: PersonStubShadowOutcome): void {
    this.shadow.add(1, { outcome });
  }

  recordCleanup(deleted: number): void {
    this.cleanup.add(deleted);
  }
}
