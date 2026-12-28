jest.mock('ky', () => ({
  __esModule: true,
  HTTPError: class HTTPError extends Error {
    constructor(public readonly response: FakeResponse) {
      super('HTTPError');
    }
  },
}));

import { HTTPError } from 'ky';
import {
  ApiError,
  getApiErrorCode,
  isNoResponseError,
  isNotFoundError,
  readApiError,
} from '../error';

interface FakeResponse {
  status: number;
  clone: () => { json: () => Promise<unknown> };
}

function httpError(status: number, body: string): HTTPError {
  const ErrorClass = HTTPError as unknown as new (response: FakeResponse) => HTTPError;
  return new ErrorClass({
    status,
    clone: () => ({ json: async () => JSON.parse(body) }),
  });
}

const apiNotFoundBody = JSON.stringify({
  success: false,
  error: { code: 'RESOURCE_NOT_FOUND', message: 'Not found', statusCode: 404 },
});

describe('readApiError', () => {
  const invalidValue = {
    code: 'INVALID_FIX_VALUE',
    message: 'Too long',
    details: { field: 'media.title', problem: 'too_long' },
  };

  it('keeps the details of an ApiError', async () => {
    const error = new ApiError('INVALID_FIX_VALUE', 400, 'Too long', invalidValue.details);

    await expect(readApiError(error)).resolves.toMatchObject(invalidValue);
  });

  it('reads the code and the details from the body of an HTTPError', async () => {
    const error = httpError(400, JSON.stringify({ success: false, error: invalidValue }));

    await expect(readApiError(error)).resolves.toMatchObject(invalidValue);
    await expect(getApiErrorCode(error)).resolves.toBe('INVALID_FIX_VALUE');
  });

  it.each([
    ['a body that is not JSON', httpError(502, '<html>')],
    ['an empty body', httpError(502, 'null')],
    ['an error of another kind', new TypeError('Failed to fetch')],
  ])('returns null for %s', async (_name, error) => {
    await expect(readApiError(error)).resolves.toBeNull();
    await expect(getApiErrorCode(error)).resolves.toBeNull();
  });
});

describe('isNotFoundError', () => {
  it('returns true for an ApiError with status 404', async () => {
    await expect(isNotFoundError(new ApiError('SHOW_NOT_FOUND', 404, 'Not found'))).resolves.toBe(
      true,
    );
  });

  it('returns false for an ApiError with another status', async () => {
    await expect(isNotFoundError(new ApiError('INTERNAL_ERROR', 500, 'Boom'))).resolves.toBe(false);
  });

  it('returns true for an HTTP 404 that carries the API error envelope', async () => {
    await expect(isNotFoundError(httpError(404, apiNotFoundBody))).resolves.toBe(true);
  });

  it('returns false for an HTTP 404 without the API error envelope', async () => {
    await expect(isNotFoundError(httpError(404, '<html>Application not found</html>'))).resolves.toBe(
      false,
    );
  });

  it('returns false for an HTTP 502', async () => {
    await expect(isNotFoundError(httpError(502, apiNotFoundBody))).resolves.toBe(false);
  });

  it('returns false for network and unknown errors', async () => {
    await expect(isNotFoundError(new TypeError('fetch failed'))).resolves.toBe(false);
    await expect(isNotFoundError(null)).resolves.toBe(false);
  });
});

describe('isNoResponseError', () => {
  it('is true when the request timed out before the server answered', () => {
    const timeout = Object.assign(new Error('Request timed out'), { name: 'TimeoutError' });

    expect(isNoResponseError(timeout)).toBe(true);
  });

  it('is true when the browser could not reach the server at all', () => {
    expect(isNoResponseError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isNoResponseError(new TypeError('Load failed'))).toBe(true);
  });

  it('is false when the server answered with an error', () => {
    expect(isNoResponseError(new ApiError('NOT_FOUND', 404, 'Not found'))).toBe(false);
    expect(isNoResponseError(httpError(500, '{}'))).toBe(false);
  });

  it('is false for a bug in our own code', () => {
    expect(isNoResponseError(new TypeError('x is not a function'))).toBe(false);
  });
});
