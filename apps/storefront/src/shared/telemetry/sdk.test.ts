import { AsyncLocalStorage } from 'node:async_hooks';

import { context, metrics, propagation, trace } from '@opentelemetry/api';

import { startTelemetry } from './sdk';

describe('startTelemetry', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    for (const api of [metrics, trace, context, propagation]) api.disable();
  });

  it('registers no global providers when telemetry is disabled', () => {
    const meterProviderBefore = metrics.getMeterProvider();
    const tracerProviderBefore = trace.getTracerProvider();

    startTelemetry({
      enabled: false,
      tracesExportRatio: 1,
      serviceName: 'ratingo-storefront',
      serviceVersion: 'local',
      environmentName: 'test',
    });

    expect(metrics.getMeterProvider()).toBe(meterProviderBefore);
    expect(trace.getTracerProvider()).toBe(tracerProviderBefore);
  });

  it.each(['BaseServer.handleRequest', 'AppRender.getBodyResult', 'AppRender.fetch'])(
    'never reads the clock inside a render when a %s span ends',
    (spanType) => {
      startTelemetry({
        enabled: true,
        tracesExportRatio: 1,
        serviceName: 'ratingo-storefront',
        serviceVersion: 'local',
        environmentName: 'test',
      });
      const render = new AsyncLocalStorage<string>();
      const span = trace
        .getTracer('next.js')
        .startSpan(spanType, { attributes: { 'next.span_type': spanType } });
      const readClock = Date.now.bind(Date);
      const clockReadsIn: (string | undefined)[] = [];
      jest.spyOn(Date, 'now').mockImplementation(() => {
        clockReadsIn.push(render.getStore());
        return readClock();
      });

      render.run('prerender', () => span.end());

      expect(clockReadsIn.length).toBeGreaterThan(0);
      expect(clockReadsIn).not.toContain('prerender');
    },
  );
});
