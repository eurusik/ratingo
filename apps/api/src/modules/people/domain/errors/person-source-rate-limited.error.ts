export class PersonSourceRateLimitedError extends Error {
  readonly code = 'PERSON_SOURCE_RATE_LIMITED';

  constructor(readonly retryAfterMs: number | null) {
    super('The person source answered 429 Too Many Requests');
    this.name = 'PersonSourceRateLimitedError';
  }
}
