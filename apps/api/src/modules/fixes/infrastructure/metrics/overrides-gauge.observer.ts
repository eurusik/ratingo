import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';

import { metrics, type ObservableCallback, type ObservableGauge } from '@opentelemetry/api';

import { errorMessage } from '@/common/utils/error.utils';
import {
  OverrideState,
  type OverrideStateType,
} from '@/modules/fixes/domain/constants/override.constants';
import {
  type IOverrideRepository,
  OVERRIDE_REPOSITORY,
} from '@/modules/fixes/domain/repositories/override.repository.interface';
import {
  METER_NAME,
  OVERRIDES_ACTIVE_METRIC,
  OVERRIDES_DETACHED_METRIC,
} from '@/telemetry/telemetry.constants';

@Injectable()
export class OverridesGaugeObserver implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OverridesGaugeObserver.name);
  private readonly observers: { gauge: ObservableGauge; observe: ObservableCallback }[] = [];

  constructor(
    @Inject(OVERRIDE_REPOSITORY)
    private readonly overrides: IOverrideRepository,
  ) {}

  onModuleInit(): void {
    this.observeCount(OVERRIDES_ACTIVE_METRIC, OverrideState.ACTIVE, 'Our texts on the site');
    this.observeCount(
      OVERRIDES_DETACHED_METRIC,
      OverrideState.DETACHED,
      'Our texts hidden because their episode can no longer be recognised',
    );
  }

  onModuleDestroy(): void {
    for (const { gauge, observe } of this.observers) gauge.removeCallback(observe);
  }

  private observeCount(metric: string, state: OverrideStateType, description: string): void {
    const gauge = metrics.getMeter(METER_NAME).createObservableGauge(metric, { description });
    const observe: ObservableCallback = async (result) => {
      try {
        result.observe(await this.overrides.countByState(state));
      } catch (error) {
        this.logger.warn(`Failed to count ${state} overrides for metrics: ${errorMessage(error)}`);
      }
    };
    gauge.addCallback(observe);
    this.observers.push({ gauge, observe });
  }
}
