import { TMDB_KEY_PROBLEM } from '../domain/setup-form';

import { silentLogger } from '../test-support/testing';
import { createTmdbKeyCheck } from './tmdb-key-check';

const answering = (status: number) =>
  jest.fn(() => Promise.resolve(new Response(null, { status }))) as unknown as typeof fetch;

describe('TMDB key check', () => {
  it('accepts a key TMDB answers 200 for, sent as api_key', async () => {
    const fetchImpl = answering(200);

    expect(await createTmdbKeyCheck(silentLogger(), fetchImpl)('my-key')).toBeNull();
    const [url] = (fetchImpl as unknown as jest.Mock).mock.calls[0] as [URL];
    expect(url.searchParams.get('api_key')).toBe('my-key');
  });

  it('says the key was rejected on 401', async () => {
    expect(await createTmdbKeyCheck(silentLogger(), answering(401))('bad')).toBe(
      TMDB_KEY_PROBLEM.REJECTED,
    );
  });

  it('says TMDB is unreachable on other statuses and logs the status', async () => {
    const logger = silentLogger();

    expect(await createTmdbKeyCheck(logger, answering(503))('key')).toBe(
      TMDB_KEY_PROBLEM.UNREACHABLE,
    );
    expect(logger.warn).toHaveBeenCalledWith('setup.tmdb_unexpected_status', { status: 503 });
  });

  it('says TMDB is unreachable when the request fails and logs why', async () => {
    const logger = silentLogger();
    const failing = jest.fn(() =>
      Promise.reject(new TypeError('fetch failed')),
    ) as unknown as typeof fetch;

    expect(await createTmdbKeyCheck(logger, failing)('key')).toBe(TMDB_KEY_PROBLEM.UNREACHABLE);
    expect(logger.warn).toHaveBeenCalledWith('setup.tmdb_unreachable', {
      error_name: 'TypeError',
      error_message: 'fetch failed',
    });
  });
});
