import { HttpError } from '../http/resilient-http.client';

import { MdblistApiException, TmdbApiException, TraktApiException } from './external-api.exception';

describe('ExternalApiException.isRateLimited', () => {
  it('is true only for an upstream 429', () => {
    expect(new MdblistApiException('quota', 429).isRateLimited()).toBe(true);
    expect(new TraktApiException('slow down', 429).isRateLimited()).toBe(true);
    expect(new MdblistApiException('unavailable', 503).isRateLimited()).toBe(false);
    expect(new MdblistApiException('API key is required').isRateLimited()).toBe(false);
  });
});

describe('TmdbApiException.fromHttpError', () => {
  it('keeps the status and the Retry-After of a 429', () => {
    const error = TmdbApiException.fromHttpError(
      new HttpError('Too Many Requests', 429, new Headers({ 'retry-after': '7' })),
    );

    expect(error.isRateLimited()).toBe(true);
    expect(error.retryAfterMs).toBe(7_000);
  });

  it('has no Retry-After when the answer gave none', () => {
    const error = TmdbApiException.fromHttpError(new HttpError('Bad Gateway', 502));

    expect(error.upstreamStatus).toBe(502);
    expect(error.retryAfterMs).toBeNull();
  });
});
