import type { MetricSample, MetricsPort } from './metrics.port';

export interface PrometheusConnection {
  baseUrl?: string;
  token?: string;
}

const QUERY_TIMEOUT_MS = 10_000;
export const QUERY_RETRY_PAUSES_MS: readonly number[] = [1_000, 3_000];
const HTTP_SERVER_ERROR = 500;
const MS_PER_SECOND = 1000;

export class MetricsQueryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MetricsQueryError';
  }
}

export class MetricsNotConfiguredError extends MetricsQueryError {
  constructor() {
    super('Grafana не налаштована');
    this.name = 'MetricsNotConfiguredError';
  }
}

class MetricsUnavailableError extends MetricsQueryError {}

interface PrometheusReply {
  status: string;
  error?: string;
  data?: { result: { metric: Record<string, string>; value: [number, string] }[] };
}

const pauseFor = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const unreachable = (error: unknown): never => {
  throw new MetricsUnavailableError(
    `Grafana недоступна (${error instanceof Error ? error.name : 'помилка'})`,
  );
};

export class PrometheusMetricsAdapter implements MetricsPort {
  constructor(
    private readonly config: PrometheusConnection,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly pause: (ms: number) => Promise<void> = pauseFor,
  ) {}

  async instant(query: string, atMs: number): Promise<MetricSample[]> {
    const { baseUrl, token } = this.config;
    if (baseUrl === undefined || token === undefined) {
      throw new MetricsNotConfiguredError();
    }
    const url = new URL(`${baseUrl.replace(/\/+$/, '')}/api/v1/query`);
    url.searchParams.set('query', query);
    url.searchParams.set('time', String(atMs / MS_PER_SECOND));
    const reply = await this.askWithRetries(url, token);
    if (reply.status !== 'success') {
      throw new MetricsQueryError('Grafana повернула помилку запиту');
    }
    return (reply.data?.result ?? [])
      .map((entry) => ({ labels: entry.metric, value: Number(entry.value[1]) }))
      .filter((sample) => Number.isFinite(sample.value));
  }

  private async askWithRetries(url: URL, token: string): Promise<PrometheusReply> {
    for (const pauseMs of QUERY_RETRY_PAUSES_MS) {
      try {
        return await this.ask(url, token);
      } catch (error) {
        if (!(error instanceof MetricsUnavailableError)) throw error;
        await this.pause(pauseMs);
      }
    }
    return this.ask(url, token);
  }

  private async ask(url: URL, token: string): Promise<PrometheusReply> {
    const response = await this.fetchImpl(url, {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(QUERY_TIMEOUT_MS),
    }).catch(unreachable);
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      const message = `Grafana відповіла HTTP ${response.status}`;
      throw response.status >= HTTP_SERVER_ERROR
        ? new MetricsUnavailableError(message)
        : new MetricsQueryError(message);
    }
    return (await response.json().catch(unreachable)) as PrometheusReply;
  }
}
