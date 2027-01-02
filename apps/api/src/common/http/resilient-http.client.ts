import { HttpStatus, Logger } from '@nestjs/common';

import { toError } from '../utils/error.utils';

/**
 * Configuration for retry behavior.
 */
export interface RetryConfig {
  /** Maximum number of retry attempts (default: 3) */
  maxRetries: number;
  /** Base delay in ms for exponential backoff (default: 1000) */
  baseDelayMs: number;
  /** Maximum total time budget in ms (default: 30000) */
  maxTotalTimeMs: number;
  /** Request timeout in ms (default: 15000) */
  timeoutMs: number;
}

/**
 * Result of a fetch operation with retry metadata.
 */
export interface FetchSuccess<T> {
  data: T;
  success: true;
  attempts: number;
}

export interface FetchFailure {
  data: null;
  success: false;
  attempts: number;
  error?: Error;
  /** True if error is retryable (429, 5xx, network) */
  isRetryable?: boolean;
}

export type FetchResult<T> = FetchSuccess<T> | FetchFailure;

type ReadBody<T> = (response: Response) => Promise<T>;

/**
 * Cloudflare-specific transient 5xx codes (520-524): unknown error, web server down,
 * connection timed out, origin unreachable, timeout occurred.
 */
const CLOUDFLARE_UNKNOWN_ERROR = 520;
const CLOUDFLARE_WEB_SERVER_DOWN = 521;
const CLOUDFLARE_CONNECTION_TIMED_OUT = 522;
const CLOUDFLARE_ORIGIN_UNREACHABLE = 523;
const CLOUDFLARE_TIMEOUT_OCCURRED = 524;

/**
 * HTTP status codes that are retryable.
 */
const RETRYABLE_STATUS_CODES = new Set<number>([
  HttpStatus.REQUEST_TIMEOUT,
  HttpStatus.TOO_MANY_REQUESTS,
  HttpStatus.INTERNAL_SERVER_ERROR,
  HttpStatus.BAD_GATEWAY,
  HttpStatus.SERVICE_UNAVAILABLE,
  HttpStatus.GATEWAY_TIMEOUT,
  CLOUDFLARE_UNKNOWN_ERROR,
  CLOUDFLARE_WEB_SERVER_DOWN,
  CLOUDFLARE_CONNECTION_TIMED_OUT,
  CLOUDFLARE_ORIGIN_UNREACHABLE,
  CLOUDFLARE_TIMEOUT_OCCURRED,
]);

/**
 * HTTP status codes that should NOT be retried.
 */
const NON_RETRYABLE_STATUS_CODES = new Set<number>([
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.UNPROCESSABLE_ENTITY,
]);

/**
 * Default retry configuration.
 */
export const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  baseDelayMs: 1000,
  maxTotalTimeMs: 30000,
  timeoutMs: 15000,
};

/**
 * Error with optional status and headers for retry logic.
 */
export interface RetryableError extends Error {
  status?: number;
  headers?: Headers;
}

/**
 * Checks if an error/status is retryable.
 */
export function isRetryableError(error: Partial<RetryableError>): boolean {
  // Malformed response body (JSON.parse failure) is deterministic — retrying won't help
  // and it is not a network error.
  if (error.name === 'SyntaxError') {
    return false;
  }

  // Network errors (no response)
  if (!error.status && error.name !== 'AbortError') {
    return true;
  }

  // Timeout
  if (error.name === 'AbortError' || error.status === HttpStatus.REQUEST_TIMEOUT) {
    return true;
  }

  // Check status code
  if (typeof error.status === 'number') {
    if (NON_RETRYABLE_STATUS_CODES.has(error.status)) {
      return false;
    }
    if (RETRYABLE_STATUS_CODES.has(error.status)) {
      return true;
    }
  }

  return false;
}

/**
 * Calculates delay with exponential backoff and jitter.
 * Formula: baseDelay * 2^attempt * (0.7 + random * 0.6)
 */
export function calculateBackoffDelay(attempt: number, baseDelayMs: number): number {
  const exponentialDelay = baseDelayMs * Math.pow(2, attempt);
  const jitter = 0.7 + Math.random() * 0.6; // 0.7 to 1.3
  return Math.round(exponentialDelay * jitter);
}

/**
 * Extracts Retry-After header value in milliseconds.
 */
export function parseRetryAfter(headers: Headers): number | null {
  const retryAfter = headers.get('retry-after');
  if (!retryAfter) return null;

  // Try parsing as seconds (most common)
  const seconds = parseFloat(retryAfter);
  if (!isNaN(seconds)) {
    return Math.round(seconds * 1000);
  }

  // Try parsing as HTTP date
  const date = Date.parse(retryAfter);
  if (!isNaN(date)) {
    return Math.max(0, date - Date.now());
  }

  return null;
}

/**
 * Sleep utility.
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Query parameter names whose values must be redacted from log output.
 *
 * External providers (OMDb, MDBList, legacy TMDB v3, etc.) accept API keys
 * as query parameters. The full request URL — including the secret — would
 * otherwise leak into every retry/timeout warn log and end up in log
 * aggregators with broader read access than the env file.
 *
 * Names are matched case-insensitively.
 */
const SENSITIVE_QUERY_PARAMS: ReadonlySet<string> = new Set([
  'apikey',
  'api_key',
  'api-key',
  'key',
  'token',
  'access_token',
  'accesstoken',
  'client_secret',
  'clientsecret',
  'secret',
  'password',
  'auth',
]);

/**
 * Redacts sensitive query parameters from a URL before logging.
 *
 * Returns a best-effort sanitised form. If the input is not a parseable URL
 * we fall back to returning a fixed placeholder rather than the raw string —
 * that way an accidentally passed key never reaches the log sink.
 */
export function redactSensitiveUrlParams(url: string): string {
  try {
    const parsed = new URL(url);
    // Snapshot the entries first. Per WHATWG URL spec, URLSearchParams
    // iterators are live — mutating via `.set()` during iteration can
    // skip entries, which would leave sensitive params un-redacted.
    for (const [name] of Array.from(parsed.searchParams)) {
      if (SENSITIVE_QUERY_PARAMS.has(name.toLowerCase())) {
        parsed.searchParams.set(name, 'REDACTED');
      }
    }
    return parsed.toString();
  } catch {
    return '<unparseable-url>';
  }
}

/**
 * Custom error class for HTTP errors with status code.
 */
export class HttpError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly headers?: Headers,
  ) {
    super(message);
    this.name = 'HttpError';
  }

  get retryAfterMs(): number | null {
    return this.headers ? parseRetryAfter(this.headers) : null;
  }
}

/**
 * Resilient HTTP client with retry logic, exponential backoff, and jitter.
 *
 * Features:
 * - Automatic retry for transient errors (429, 5xx, network errors)
 * - Exponential backoff with jitter to prevent thundering herd
 * - Respects Retry-After header
 * - Total time budget to prevent infinite retries
 * - Request timeout with AbortController
 * - Error classification (retryable vs non-retryable)
 */
export class ResilientHttpClient {
  private readonly logger = new Logger(ResilientHttpClient.name);
  private readonly config: RetryConfig;

  constructor(
    config: Partial<RetryConfig> = {},
    private readonly describeUrl: (url: string) => string = redactSensitiveUrlParams,
  ) {
    this.config = { ...DEFAULT_RETRY_CONFIG, ...config };
  }

  /**
   * Performs a fetch request with automatic retry for transient errors.
   *
   * @param url - URL to fetch
   * @param options - Fetch options
   * @returns FetchResult with data, success status, and metadata
   */
  async fetch<T>(url: string, options: RequestInit = {}): Promise<FetchResult<T>> {
    return this.request(url, options, async (response) => (await response.json()) as T);
  }

  async fetchBytes(url: string, options: RequestInit = {}): Promise<FetchResult<Buffer>> {
    return this.request(url, options, async (response) =>
      Buffer.from(await response.arrayBuffer()),
    );
  }

  async send(url: string, options: RequestInit): Promise<FetchResult<null>> {
    return this.request(url, options, async (response) => {
      await response.body?.cancel();
      return null;
    });
  }

  private async request<T>(
    url: string,
    options: RequestInit,
    readBody: ReadBody<T>,
  ): Promise<FetchResult<T>> {
    const startTime = Date.now();
    let lastError: Error | undefined;
    let attempts = 0;

    for (let attempt = 0; attempt <= this.config.maxRetries; attempt++) {
      attempts = attempt + 1;

      // Check total time budget
      const elapsed = Date.now() - startTime;
      if (elapsed >= this.config.maxTotalTimeMs) {
        this.logger.debug(
          `Time budget exhausted after ${elapsed}ms and ${attempts} attempts: ${this.describeUrl(url)}`,
        );
        break;
      }

      try {
        const data = await this.doFetch(url, options, readBody);
        return { data, success: true, attempts };
      } catch (error: unknown) {
        const retryableError = error as Partial<RetryableError>;
        lastError = toError(error);

        const canRetry = isRetryableError(retryableError);

        // Don't retry non-retryable errors
        if (!canRetry) {
          this.logger.debug(
            `Non-retryable error (${retryableError.status ?? retryableError.name}): ${this.describeUrl(url)}`,
          );
          return {
            data: null,
            success: false,
            attempts,
            error: lastError,
            isRetryable: false,
          };
        }

        // Don't retry if we've exhausted attempts
        if (attempt >= this.config.maxRetries) {
          this.logger.debug(
            `Max retries (${this.config.maxRetries}) exhausted: ${this.describeUrl(url)}`,
          );
          break;
        }

        // Calculate delay with Retry-After header support
        const delayMs = this.calculateRetryDelay(retryableError, attempt, startTime);

        // Check if delay would exceed time budget
        const remainingTime = this.config.maxTotalTimeMs - (Date.now() - startTime);
        if (delayMs >= remainingTime) {
          this.logger.debug(
            `Delay ${delayMs}ms would exceed time budget (${remainingTime}ms remaining): ${this.describeUrl(url)}`,
          );
          break;
        }

        this.logger.debug(
          `Retry ${attempt + 1}/${this.config.maxRetries} after ${delayMs}ms (${retryableError.status ?? retryableError.name}): ${this.describeUrl(url)}`,
        );

        await sleep(delayMs);
      }
    }

    return {
      data: null,
      success: false,
      attempts,
      error: lastError,
      isRetryable: lastError ? isRetryableError(lastError) : undefined,
    };
  }

  /**
   * Calculates retry delay, respecting Retry-After header for 429 responses.
   */
  private calculateRetryDelay(
    error: Partial<RetryableError>,
    attempt: number,
    _startTime: number,
  ): number {
    let delayMs = calculateBackoffDelay(attempt, this.config.baseDelayMs);

    // Respect Retry-After header for 429
    if (error.status === HttpStatus.TOO_MANY_REQUESTS && error.headers) {
      const retryAfterMs = parseRetryAfter(error.headers);
      if (retryAfterMs !== null) {
        delayMs = Math.max(delayMs, retryAfterMs);
      }
    }

    return delayMs;
  }

  /**
   * Performs a single fetch request with timeout.
   */
  private async doFetch<T>(url: string, options: RequestInit, readBody: ReadBody<T>): Promise<T> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.config.timeoutMs);

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new HttpError(
          `${response.status} ${response.statusText}`,
          response.status,
          response.headers,
        );
      }

      // Must be awaited: otherwise `finally` clears the timeout before the body is read, so a
      // stalled body would hang past the timeout, and body-read AbortError/SyntaxError would
      // bypass the catch below.
      return await readBody(response);
    } catch (error: unknown) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new HttpError('Request timeout', 408);
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * Convenience method for GET requests.
   */
  async get<T>(url: string, headers?: HeadersInit): Promise<FetchResult<T>> {
    return this.fetch<T>(url, { method: 'GET', headers });
  }

  /**
   * Convenience method for POST requests.
   */
  async post<T>(url: string, body: unknown, headers?: HeadersInit): Promise<FetchResult<T>> {
    return this.fetch<T>(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  }
}

/**
 * Shared instance with default configuration.
 */
export const resilientHttp = new ResilientHttpClient();
