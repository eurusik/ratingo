import { Injectable } from '@nestjs/common';

import { type Counter, metrics } from '@opentelemetry/api';

import { type IOverrideMetrics } from '@/modules/fixes/domain/ports/override-metrics.port';
import { METER_NAME, OVERRIDES_DRIFT_METRIC } from '@/telemetry/telemetry.constants';

@Injectable()
export class OtelOverrideMetricsAdapter implements IOverrideMetrics {
  private readonly drift: Counter = metrics
    .getMeter(METER_NAME)
    .createCounter(OVERRIDES_DRIFT_METRIC, {
      description: 'Our texts that something wrote over without going through source writes',
    });

  constructor() {
    this.drift.add(0);
  }

  recordDrift(count: number): void {
    this.drift.add(count);
  }
}
