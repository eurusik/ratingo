import { metrics } from '@opentelemetry/api';

import { PEOPLE_ENRICHMENT_METRIC } from '@/telemetry/telemetry.constants';
import { createTestMeterProvider } from '@/telemetry/telemetry.testing';

import { OtelPersonEnrichmentMetricsAdapter } from './otel-person-enrichment-metrics.adapter';

describe('OtelPersonEnrichmentMetricsAdapter', () => {
  let collect: ReturnType<typeof createTestMeterProvider>['collect'];

  beforeEach(() => {
    const testProvider = createTestMeterProvider();
    collect = testProvider.collect;
    metrics.setGlobalMeterProvider(testProvider.provider);
  });

  afterEach(() => {
    metrics.disable();
  });

  it('starts every outcome at zero, so a ratio over a fresh deploy is defined', async () => {
    new OtelPersonEnrichmentMetricsAdapter();

    const points = await collect(PEOPLE_ENRICHMENT_METRIC);

    expect(points.map((point) => point.attributes.outcome).sort()).toEqual([
      'bot_skipped',
      'budget_unavailable',
      'failed',
      'gone',
      'ip_over_budget',
      'over_budget',
      'paused',
      'synced',
    ]);
    expect(points.every((point) => point.value === 0)).toBe(true);
  });

  it('counts each view by outcome', async () => {
    const adapter = new OtelPersonEnrichmentMetricsAdapter();

    adapter.record('over_budget');
    adapter.record('over_budget');
    adapter.record('synced');

    await expect(collect(PEOPLE_ENRICHMENT_METRIC)).resolves.toEqual(
      expect.arrayContaining([
        { value: 2, attributes: { outcome: 'over_budget' } },
        { value: 1, attributes: { outcome: 'synced' } },
      ]),
    );
  });
});
