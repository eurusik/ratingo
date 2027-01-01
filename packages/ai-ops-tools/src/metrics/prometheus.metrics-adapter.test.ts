import { recordingLogger } from '../testing/recording-logger';

import {
  MetricsQueryError,
  PrometheusMetricsAdapter,
  QUERY_RETRY_PAUSES_MS,
} from './prometheus.metrics-adapter';

const CONFIG = {
  baseUrl: 'https://grafana.example/api/datasources/proxy/uid/prom/',
  token: 't0ken',
};

const json = (status: number, body: unknown) =>
  jest.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe('PrometheusMetricsAdapter', () => {
  it('queries at the given instant with a bearer token and parses samples', async () => {
    const fetchImpl = json(200, {
      status: 'success',
      data: {
        result: [
          { metric: { queue: 'a' }, value: [1, '2.5'] },
          { metric: {}, value: [1, 'NaN'] },
        ],
      },
    });
    const samples = await new PrometheusMetricsAdapter(CONFIG, fetchImpl).instant(
      'up',
      1_700_000_000_000,
    );
    expect(samples).toEqual([{ labels: { queue: 'a' }, value: 2.5 }]);
    const [url, init] = fetchImpl.mock.calls[0] as [URL, RequestInit];
    expect(url.pathname).toBe('/api/datasources/proxy/uid/prom/api/v1/query');
    expect(url.searchParams.get('time')).toBe('1700000000');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer t0ken');
  });

  it('fails clearly when Grafana is not configured', async () => {
    await expect(new PrometheusMetricsAdapter({}).instant('up', 0)).rejects.toThrow(
      'не налаштована',
    );
  });

  it('reports the status code but never the token on HTTP errors', async () => {
    const error = await new PrometheusMetricsAdapter(CONFIG, json(401, {}))
      .instant('up', 0)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(MetricsQueryError);
    expect((error as Error).message).toContain('401');
    expect((error as Error).message).not.toContain('t0ken');
  });

  describe('when Grafana does not answer', () => {
    const ok = () =>
      new Response(
        JSON.stringify({ status: 'success', data: { result: [{ metric: {}, value: [1, '7'] }] } }),
      );
    const failed = (status: number) => () => new Response('<html></html>', { status });
    const refused = () => {
      throw new TypeError('fetch failed');
    };
    const cutOff = () => new Response('{"status":"succ');

    const ask = async (...answers: (() => Response)[]) => {
      const fetchImpl = jest.fn(async () => (answers.shift() ?? ok)());
      const pauses: number[] = [];
      const logger = recordingLogger();
      const adapter = new PrometheusMetricsAdapter(CONFIG, fetchImpl, {
        logger,
        pause: async (ms) => {
          pauses.push(ms);
        },
      });
      const outcome = await adapter.instant('up', 0).catch((error: unknown) => error);
      return { outcome, calls: fetchImpl.mock.calls.length, pauses, warnings: logger.warnings };
    };

    it.each([
      ['HTTP 522', failed(522)],
      ['HTTP 500', failed(500)],
      ['a dropped connection', refused],
      ['a reply cut off halfway', cutOff],
    ])('asks again after %s', async (_name, failure) => {
      const { outcome, calls, pauses } = await ask(failure);

      expect(outcome).toEqual([{ labels: {}, value: 7 }]);
      expect(calls).toBe(2);
      expect(pauses).toEqual(QUERY_RETRY_PAUSES_MS.slice(0, 1));
    });

    it('logs the reason of every attempt it repeats, without the token', async () => {
      const { warnings } = await ask(failed(522), refused);

      expect(warnings).toEqual([
        'metrics query asked again after: Grafana відповіла HTTP 522',
        'metrics query asked again after: Grafana недоступна (TypeError)',
      ]);
    });

    it('waits before every retry, gives up after the last one and reports that failure', async () => {
      const { outcome, calls, pauses } = await ask(refused, failed(503), failed(522));

      expect(outcome).toBeInstanceOf(MetricsQueryError);
      expect((outcome as Error).message).toBe('Grafana відповіла HTTP 522');
      expect(calls).toBe(QUERY_RETRY_PAUSES_MS.length + 1);
      expect(pauses).toEqual(QUERY_RETRY_PAUSES_MS);
    });

    it.each([400, 401, 403, 404, 422, 429])(
      'does not repeat a refused query: HTTP %i',
      async (status) => {
        const { outcome, calls, pauses } = await ask(failed(status));

        expect((outcome as Error).message).toBe(`Grafana відповіла HTTP ${status}`);
        expect(calls).toBe(1);
        expect(pauses).toEqual([]);
      },
    );

    it('does not repeat a query that Prometheus itself rejected', async () => {
      const { outcome, calls } = await ask(() => new Response('{"status":"error"}'));

      expect(outcome).toBeInstanceOf(MetricsQueryError);
      expect(calls).toBe(1);
    });
  });
});
