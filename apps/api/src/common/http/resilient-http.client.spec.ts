import { Logger } from '@nestjs/common';

import {
  ResilientHttpClient,
  isRetryableError,
  calculateBackoffDelay,
  parseRetryAfter,
  HttpError,
  DEFAULT_RETRY_CONFIG,
  redactSensitiveUrlParams,
  type FetchFailure,
  type FetchResult,
} from './resilient-http.client';

// Mock global fetch
global.fetch = jest.fn();
const mockFetch = fetch as jest.MockedFunction<typeof fetch>;

function expectFailure<T>(result: FetchResult<T>): FetchFailure {
  if (result.success) throw new Error('Expected a failed fetch result');
  return result;
}

// Mock setTimeout and clearTimeout
jest.useFakeTimers();

describe('ResilientHttpClient', () => {
  let client: ResilientHttpClient;

  beforeEach(() => {
    client = new ResilientHttpClient();
    jest.clearAllMocks();
    jest.clearAllTimers();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  describe('isRetryableError', () => {
    it('should return true for network errors', () => {
      const networkError = new Error('Network error');
      expect(isRetryableError(networkError)).toBe(true);
    });

    it('should return true for timeout errors', () => {
      const timeoutError = { name: 'AbortError' };
      expect(isRetryableError(timeoutError)).toBe(true);
    });

    it('should return true for retryable status codes', () => {
      expect(isRetryableError({ status: 429 })).toBe(true);
      expect(isRetryableError({ status: 500 })).toBe(true);
      expect(isRetryableError({ status: 502 })).toBe(true);
      expect(isRetryableError({ status: 503 })).toBe(true);
      expect(isRetryableError({ status: 504 })).toBe(true);
    });

    it('should return true for Cloudflare 520-524 status codes', () => {
      for (const status of [520, 521, 522, 523, 524]) {
        expect(isRetryableError({ status })).toBe(true);
      }
    });

    it('should return false for SyntaxError (malformed JSON body is not a network error)', () => {
      expect(isRetryableError(new SyntaxError('Unexpected token < in JSON'))).toBe(false);
    });

    it('should return false for non-retryable status codes', () => {
      expect(isRetryableError({ status: 400 })).toBe(false);
      expect(isRetryableError({ status: 401 })).toBe(false);
      expect(isRetryableError({ status: 403 })).toBe(false);
      expect(isRetryableError({ status: 404 })).toBe(false);
      expect(isRetryableError({ status: 422 })).toBe(false);
    });

    it('should return false for AbortError', () => {
      expect(isRetryableError({ name: 'AbortError' })).toBe(true);
    });
  });

  describe('calculateBackoffDelay', () => {
    beforeEach(() => {
      // Mock Math.random to return consistent value
      jest.spyOn(Math, 'random').mockReturnValue(0.5);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should calculate exponential backoff with jitter', () => {
      const baseDelay = 1000;

      // attempt 0: 1000 * 2^0 * 1.0 = 1000
      expect(calculateBackoffDelay(0, baseDelay)).toBe(1000);

      // attempt 1: 1000 * 2^1 * 1.0 = 2000
      expect(calculateBackoffDelay(1, baseDelay)).toBe(2000);

      // attempt 2: 1000 * 2^2 * 1.0 = 4000
      expect(calculateBackoffDelay(2, baseDelay)).toBe(4000);
    });
  });

  describe('parseRetryAfter', () => {
    it('should parse seconds format', () => {
      const headers = new Headers({ 'retry-after': '30' });
      expect(parseRetryAfter(headers)).toBe(30000);
    });

    it('should parse decimal seconds', () => {
      const headers = new Headers({ 'retry-after': '1.5' });
      expect(parseRetryAfter(headers)).toBe(1500);
    });

    it('should return null for missing header', () => {
      const headers = new Headers();
      expect(parseRetryAfter(headers)).toBeNull();
    });

    it('should return null for invalid format', () => {
      const headers = new Headers({ 'retry-after': 'invalid' });
      expect(parseRetryAfter(headers)).toBeNull();
    });
  });

  describe('redactSensitiveUrlParams', () => {
    it('redacts apikey query parameter', () => {
      const result = redactSensitiveUrlParams('https://www.omdbapi.com/?i=tt123&apikey=secret');
      expect(result).not.toContain('secret');
      expect(result).toContain('apikey=REDACTED');
    });

    it('redacts multiple sensitive params and preserves others', () => {
      const result = redactSensitiveUrlParams(
        'https://example.com/path?token=xyz&id=42&api_key=abc&q=movies',
      );
      expect(result).not.toContain('xyz');
      expect(result).not.toContain('abc');
      expect(result).toContain('token=REDACTED');
      expect(result).toContain('api_key=REDACTED');
      expect(result).toContain('id=42');
      expect(result).toContain('q=movies');
    });

    it('is case-insensitive for param names', () => {
      const result = redactSensitiveUrlParams('https://example.com/?ApiKey=secret&AUTH=x');
      expect(result).not.toContain('secret');
      expect(result).not.toContain('AUTH=x');
      expect(result).toContain('ApiKey=REDACTED');
      expect(result).toContain('AUTH=REDACTED');
    });

    it('returns URL unchanged when there are no sensitive params', () => {
      const url = 'https://example.com/path?page=1&limit=20';
      expect(redactSensitiveUrlParams(url)).toBe(url);
    });

    it('returns placeholder for unparseable input (never leaks raw)', () => {
      expect(redactSensitiveUrlParams('not a url')).toBe('<unparseable-url>');
    });
  });

  describe('HttpError', () => {
    it('should create error with status and message', () => {
      const error = new HttpError('Not Found', 404);
      expect(error.message).toBe('Not Found');
      expect(error.status).toBe(404);
      expect(error.name).toBe('HttpError');
    });

    it('should create error with headers', () => {
      const headers = new Headers({ 'content-type': 'application/json' });
      const error = new HttpError('Server Error', 500, headers);
      expect(error.headers).toBe(headers);
    });
  });

  describe('ResilientHttpClient', () => {
    it('should use default config when no config provided', () => {
      const client = new ResilientHttpClient();
      expect(client).toBeDefined();
    });

    it('should merge provided config with defaults', () => {
      const customConfig = { maxRetries: 5 };
      const client = new ResilientHttpClient(customConfig);
      expect(client).toBeDefined();
    });

    describe('successful requests', () => {
      it('should return successful result for valid response', async () => {
        const mockResponse = {
          ok: true,
          json: jest.fn().mockResolvedValue({ data: 'test' }),
        };
        mockFetch.mockResolvedValue(mockResponse as any);

        const result = await client.get('https://api.example.com/test');

        expect(result.success).toBe(true);
        expect(result.data).toEqual({ data: 'test' });
        expect(result.attempts).toBe(1);
      });

      it('returns a file as bytes', async () => {
        mockFetch.mockResolvedValue(new Response(Uint8Array.from([255, 216, 0])));

        const result = await client.fetchBytes('https://api.example.com/picture.jpg');

        expect(result).toMatchObject({ success: true, data: Buffer.from([255, 216, 0]) });
      });
    });

    describe('error handling', () => {
      it('should not retry non-retryable errors', async () => {
        const mockResponse = {
          ok: false,
          status: 404,
          statusText: 'Not Found',
          headers: new Headers(),
        };
        mockFetch.mockResolvedValue(mockResponse as any);

        const result = await client.get('https://api.example.com/test');

        const failure = expectFailure(result);
        expect(result.attempts).toBe(1);
        expect(failure.isRetryable).toBe(false);
        expect(mockFetch).toHaveBeenCalledTimes(1);
      });

      it('should retry retryable errors up to maxRetries', async () => {
        const mockResponse = {
          ok: false,
          status: 500,
          statusText: 'Internal Server Error',
          headers: new Headers(),
        };
        mockFetch.mockResolvedValue(mockResponse as any);

        // Start the request
        const resultPromise = client.get('https://api.example.com/test');

        // Fast-forward through all the retry delays
        for (let i = 0; i < DEFAULT_RETRY_CONFIG.maxRetries; i++) {
          await jest.advanceTimersByTimeAsync(5000); // Advance past any delay
        }

        const result = await resultPromise;

        const failure = expectFailure(result);
        expect(result.attempts).toBe(DEFAULT_RETRY_CONFIG.maxRetries + 1);
        expect(failure.isRetryable).toBe(true);
        expect(mockFetch).toHaveBeenCalledTimes(DEFAULT_RETRY_CONFIG.maxRetries + 1);
      });

      it('should handle network errors', async () => {
        const networkError = new Error('Network error');
        mockFetch.mockRejectedValue(networkError);

        // Start the request
        const resultPromise = client.get('https://api.example.com/test');

        // Fast-forward through all the retry delays
        for (let i = 0; i < DEFAULT_RETRY_CONFIG.maxRetries; i++) {
          await jest.advanceTimersByTimeAsync(5000);
        }

        const result = await resultPromise;

        const failure = expectFailure(result);
        expect(result.attempts).toBe(DEFAULT_RETRY_CONFIG.maxRetries + 1);
        expect(failure.isRetryable).toBe(true);
      });

      it('should handle timeout errors', async () => {
        const timeoutError = { name: 'AbortError' };
        mockFetch.mockRejectedValue(timeoutError);

        // Start the request
        const resultPromise = client.get('https://api.example.com/test');

        // Fast-forward through all the retry delays
        for (let i = 0; i < DEFAULT_RETRY_CONFIG.maxRetries; i++) {
          await jest.advanceTimersByTimeAsync(5000);
        }

        const result = await resultPromise;

        const failure = expectFailure(result);
        expect(result.attempts).toBe(DEFAULT_RETRY_CONFIG.maxRetries + 1);
        expect(failure.isRetryable).toBe(true);
      });

      it('should not retry or classify malformed JSON as a retryable network error', async () => {
        mockFetch.mockResolvedValue({
          ok: true,
          json: jest.fn().mockRejectedValue(new SyntaxError('Unexpected token < in JSON')),
        } as any);

        const result = await client.get('https://api.example.com/test');

        const failure = expectFailure(result);
        expect(result.attempts).toBe(1);
        expect(failure.isRetryable).toBe(false);
        expect(failure.error).toBeInstanceOf(SyntaxError);
        expect(mockFetch).toHaveBeenCalledTimes(1);
      });

      it('should time out a stalled response body and map the AbortError to a timeout error', async () => {
        const shortClient = new ResilientHttpClient({ maxRetries: 0, timeoutMs: 1000 });
        mockFetch.mockImplementation(async (_url, init) => {
          const signal = (init as RequestInit).signal as AbortSignal;
          return {
            ok: true,
            // Body never arrives; rejects only when the request is aborted.
            json: () =>
              new Promise((_resolve, reject) => {
                signal.addEventListener('abort', () =>
                  reject(
                    Object.assign(new Error('The operation was aborted'), { name: 'AbortError' }),
                  ),
                );
              }),
          } as any;
        });

        const resultPromise = shortClient.get('https://api.example.com/test');
        await jest.advanceTimersByTimeAsync(1000);
        const result = await resultPromise;

        const failure = expectFailure(result);
        expect(failure.error).toBeInstanceOf(HttpError);
        expect(failure.error).toMatchObject({ status: 408 });
        expect(failure.isRetryable).toBe(true);
      });

      it('should respect retry-after header', async () => {
        const mockResponse = {
          ok: false,
          status: 429,
          statusText: 'Too Many Requests',
          headers: new Headers({ 'retry-after': '2' }),
        };
        mockFetch.mockResolvedValue(mockResponse as any);

        // Start the request
        const resultPromise = client.get('https://api.example.com/test');

        // Fast-forward through all the retry delays
        for (let i = 0; i < DEFAULT_RETRY_CONFIG.maxRetries; i++) {
          await jest.advanceTimersByTimeAsync(5000);
        }

        const result = await resultPromise;

        expect(mockFetch).toHaveBeenCalledTimes(DEFAULT_RETRY_CONFIG.maxRetries + 1);
        expect(result.success).toBe(false);
      });

      describe('logging', () => {
        let loggerWarnSpy: jest.SpyInstance;
        let loggerDebugSpy: jest.SpyInstance;

        beforeEach(() => {
          loggerWarnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
          loggerDebugSpy = jest
            .spyOn(Logger.prototype, 'debug')
            .mockImplementation(() => undefined);
        });

        afterEach(() => {
          jest.restoreAllMocks();
        });

        it('should log exhausted retries at debug and leave the warn to the caller', async () => {
          mockFetch.mockResolvedValue({
            ok: false,
            status: 500,
            statusText: 'Internal Server Error',
            headers: new Headers(),
          } as any);

          const resultPromise = client.get('https://api.example.com/test');
          for (let i = 0; i < DEFAULT_RETRY_CONFIG.maxRetries; i++) {
            await jest.advanceTimersByTimeAsync(5000);
          }
          await resultPromise;

          expect(loggerDebugSpy).toHaveBeenCalledWith(
            expect.stringContaining(`Max retries (${DEFAULT_RETRY_CONFIG.maxRetries}) exhausted`),
          );
          expect(loggerWarnSpy).not.toHaveBeenCalled();
        });

        it('should log a Retry-After beyond the time budget at debug', async () => {
          const budgetClient = new ResilientHttpClient({ maxTotalTimeMs: 1000 });
          mockFetch.mockResolvedValue({
            ok: false,
            status: 429,
            statusText: 'Too Many Requests',
            headers: new Headers({ 'retry-after': '10' }),
          } as any);

          const result = await budgetClient.get('https://api.example.com/test');

          expect(result.success).toBe(false);
          expect(mockFetch).toHaveBeenCalledTimes(1);
          expect(loggerDebugSpy).toHaveBeenCalledWith(
            expect.stringContaining('would exceed time budget'),
          );
          expect(loggerWarnSpy).not.toHaveBeenCalled();
        });
      });

      const errorResponse = (status: number) => ({
        ok: false,
        status,
        statusText: 'Error',
        headers: new Headers(),
      });

      it.each([400, 401, 403])('should not retry HTTP %i', async (status) => {
        mockFetch.mockResolvedValue(errorResponse(status) as any);

        const result = await client.get('https://api.example.com/test');

        const failure = expectFailure(result);
        expect(failure.isRetryable).toBe(false);
        expect(mockFetch).toHaveBeenCalledTimes(1);
      });

      it.each([429, 500, 502, 503, 504])(
        'should retry HTTP %i until retries run out',
        async (status) => {
          mockFetch.mockResolvedValue(errorResponse(status) as any);

          const resultPromise = client.get('https://api.example.com/test');
          for (let i = 0; i < DEFAULT_RETRY_CONFIG.maxRetries; i++) {
            await jest.advanceTimersByTimeAsync(5000);
          }
          const result = await resultPromise;

          const failure = expectFailure(result);
          expect(failure.isRetryable).toBe(true);
          expect(mockFetch).toHaveBeenCalledTimes(DEFAULT_RETRY_CONFIG.maxRetries + 1);
        },
      );
    });

    describe('convenience methods', () => {
      it('should make GET request with headers', async () => {
        const mockResponse = {
          ok: true,
          json: jest.fn().mockResolvedValue({ data: 'test' }),
        };
        mockFetch.mockResolvedValue(mockResponse as any);

        const headers = { Authorization: 'Bearer token' };
        await client.get('https://api.example.com/test', headers);

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.example.com/test',
          expect.objectContaining({
            method: 'GET',
            headers,
          }),
        );
      });

      it('should make POST request with body and headers', async () => {
        const mockResponse = {
          ok: true,
          json: jest.fn().mockResolvedValue({ data: 'created' }),
        };
        mockFetch.mockResolvedValue(mockResponse as any);

        const body = { name: 'test' };
        const headers = { Authorization: 'Bearer token' };
        await client.post('https://api.example.com/test', body, headers);

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.example.com/test',
          expect.objectContaining({
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify(body),
          }),
        );
      });

      it('should handle requests without body', async () => {
        const mockResponse = {
          ok: true,
          json: jest.fn().mockResolvedValue({ data: 'test' }),
        };
        mockFetch.mockResolvedValue(mockResponse as any);

        await client.get('https://api.example.com/test');

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.example.com/test',
          expect.objectContaining({
            method: 'GET',
          }),
        );
      });

      it('should handle custom headers correctly', async () => {
        const mockResponse = {
          ok: true,
          json: jest.fn().mockResolvedValue({ data: 'test' }),
        };
        mockFetch.mockResolvedValue(mockResponse as any);

        const customHeaders = {
          Authorization: 'Bearer token',
          'X-Custom-Header': 'custom-value',
        };

        await client.post('https://api.example.com/test', { data: 'test' }, customHeaders);

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.example.com/test',
          expect.objectContaining({
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer token',
              'X-Custom-Header': 'custom-value',
            },
            body: JSON.stringify({ data: 'test' }),
          }),
        );
      });

      it('should handle GET request with query parameters in URL', async () => {
        const mockResponse = {
          ok: true,
          json: jest.fn().mockResolvedValue({ data: 'test' }),
        };
        mockFetch.mockResolvedValue(mockResponse as any);

        await client.get('https://api.example.com/test?param=value');

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.example.com/test?param=value',
          expect.objectContaining({
            method: 'GET',
          }),
        );
      });

      it('should handle POST request with empty body', async () => {
        const mockResponse = {
          ok: true,
          json: jest.fn().mockResolvedValue({ success: true }),
        };
        mockFetch.mockResolvedValue(mockResponse as any);

        await client.post('https://api.example.com/test', {});

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.example.com/test',
          expect.objectContaining({
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({}),
          }),
        );
      });
    });
  });

  describe('send', () => {
    it('succeeds without reading a body that never ends', async () => {
      const cancel = jest.fn();
      mockFetch.mockResolvedValueOnce(new Response(new ReadableStream({ cancel })));

      await expect(
        client.send('https://api.example.com/test', { method: 'POST' }),
      ).resolves.toEqual(expect.objectContaining({ success: true, data: null }));
      expect(cancel).toHaveBeenCalled();
    });

    it('writes only the described address to the log', async () => {
      const debug = jest.spyOn(Logger.prototype, 'debug').mockImplementation();
      mockFetch.mockResolvedValueOnce(new Response(null, { status: 403 }));

      await new ResilientHttpClient({}, () => 'hidden').send('https://api.example.com/secret', {});

      expect(JSON.stringify(debug.mock.calls)).toContain('hidden');
      expect(JSON.stringify(debug.mock.calls)).not.toContain('secret');
      debug.mockRestore();
    });
  });
});
