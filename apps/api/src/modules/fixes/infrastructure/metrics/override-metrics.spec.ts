import { Logger } from '@nestjs/common';

import { metrics } from '@opentelemetry/api';

import {
  OVERRIDES_ACTIVE_METRIC,
  OVERRIDES_DETACHED_METRIC,
  OVERRIDES_DRIFT_METRIC,
} from '@/telemetry/telemetry.constants';
import { createTestMeterProvider } from '@/telemetry/telemetry.testing';

import { OtelOverrideMetricsAdapter } from './otel-override-metrics.adapter';
import { OverridesGaugeObserver } from './overrides-gauge.observer';

describe('override metrics', () => {
  let collect: ReturnType<typeof createTestMeterProvider>['collect'];
  const countByState = jest.fn();
  const createObserver = () => new OverridesGaugeObserver({ countByState } as never);

  beforeEach(() => {
    const testProvider = createTestMeterProvider();
    collect = testProvider.collect;
    metrics.setGlobalMeterProvider(testProvider.provider);
    countByState.mockImplementation((state: string) => Promise.resolve(state === 'active' ? 5 : 2));
  });

  afterEach(() => {
    metrics.disable();
  });

  it('reports shown and hidden texts', async () => {
    createObserver().onModuleInit();

    await expect(collect(OVERRIDES_ACTIVE_METRIC)).resolves.toEqual([{ value: 5, attributes: {} }]);
    await expect(collect(OVERRIDES_DETACHED_METRIC)).resolves.toEqual([
      { value: 2, attributes: {} },
    ]);
  });

  it('reports nothing when counting fails or after the module is gone', async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const observer = createObserver();
    observer.onModuleInit();
    countByState.mockRejectedValue(new Error('db down'));
    await expect(collect(OVERRIDES_ACTIVE_METRIC)).resolves.toHaveLength(0);

    observer.onModuleDestroy();
    countByState.mockResolvedValue(1);
    await expect(collect(OVERRIDES_ACTIVE_METRIC)).resolves.toHaveLength(0);
  });

  it('counts drift from zero, so the first one is visible', async () => {
    const adapter = new OtelOverrideMetricsAdapter();
    await expect(collect(OVERRIDES_DRIFT_METRIC)).resolves.toEqual([{ value: 0, attributes: {} }]);

    adapter.recordDrift(3);
    await expect(collect(OVERRIDES_DRIFT_METRIC)).resolves.toEqual([{ value: 3, attributes: {} }]);
  });
});
