/**
 * @jest-environment node
 */
import { inspect } from 'node:util';

const SECRET = 'internal-secret-value-0123456789abcdef';
const HEADER = 'x-ratingo-internal';
const BASE_URL = 'http://api.railway.internal:3000/api';

class FakeHTTPError extends Error {
  constructor(
    public readonly response: Response,
    public readonly request: Request,
    public readonly options: { headers: Headers },
  ) {
    super('Request failed with status code 502 Bad Gateway');
    this.name = 'HTTPError';
  }
}

class FakeTimeoutError extends Error {
  constructor(public readonly request: Request) {
    super('Request timed out');
    this.name = 'TimeoutError';
  }
}

function requestWithSecret(): Request {
  return new Request(`${BASE_URL}/catalog/movies`, { headers: { [HEADER]: SECRET } });
}

async function loadClient(failure: () => Error) {
  const instance = { get: jest.fn(() => ({ json: () => Promise.reject(failure()) })) };
  jest.doMock('ky', () =>
    Object.assign(jest.fn(), {
      create: jest.fn(() => instance),
      HTTPError: FakeHTTPError,
      TimeoutError: FakeTimeoutError,
    }),
  );
  jest.doMock('../../auth/refresh', () => ({
    refreshTokens: jest.fn(),
    isRefreshEndpoint: jest.fn(),
  }));
  jest.doMock('../../auth/token-storage', () => ({ tokenStorage: { clearTokens: jest.fn() } }));
  const client = await import('../client');
  client.configureApiClient({ baseUrl: BASE_URL, headers: { [HEADER]: SECRET } });
  return client;
}

describe('configured headers in API errors', () => {
  beforeEach(() => {
    jest.resetModules();
  });

  it('removes the configured header from an HTTP error and keeps the error usable', async () => {
    const { apiGet } = await loadClient(
      () =>
        new FakeHTTPError(new Response('Bad gateway', { status: 502 }), requestWithSecret(), {
          headers: new Headers({ [HEADER]: SECRET }),
        }),
    );

    const error = await apiGet('catalog/movies').catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(FakeHTTPError);
    expect((error as FakeHTTPError).response.status).toBe(502);
    expect(inspect(error, { depth: 10 })).not.toContain(SECRET);
  });

  it('removes the configured header from a timeout error', async () => {
    const { apiGet } = await loadClient(() => new FakeTimeoutError(requestWithSecret()));

    const error = await apiGet('catalog/movies').catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(FakeTimeoutError);
    expect(inspect(error, { depth: 10 })).not.toContain(SECRET);
  });

  it('leaves unrelated errors untouched', async () => {
    const failure = new TypeError('fetch failed');
    const { apiGet } = await loadClient(() => failure);

    await expect(apiGet('catalog/movies')).rejects.toBe(failure);
  });
});
