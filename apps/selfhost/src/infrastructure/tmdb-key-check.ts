import { type FindTmdbKeyProblem } from '../application/ports';
import { TMDB_KEY_PROBLEM } from '../domain/setup-form';

import { type Logger } from './json-logger';

const TMDB_CONFIGURATION_URL = 'https://api.themoviedb.org/3/configuration';
const TIMEOUT_MS = 10_000;
const UNAUTHORIZED = 401;

export const createTmdbKeyCheck =
  (logger: Logger, fetchImpl: typeof fetch = fetch): FindTmdbKeyProblem =>
  async (apiKey) => {
    const url = new URL(TMDB_CONFIGURATION_URL);
    url.searchParams.set('api_key', apiKey);
    try {
      const response = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (response.ok) return null;
      if (response.status === UNAUTHORIZED) return TMDB_KEY_PROBLEM.REJECTED;
      logger.warn('setup.tmdb_unexpected_status', { status: response.status });
      return TMDB_KEY_PROBLEM.UNREACHABLE;
    } catch (error) {
      logger.warn('setup.tmdb_unreachable', {
        error_name: error instanceof Error ? error.name : 'unknown',
        error_message: error instanceof Error ? error.message : String(error),
      });
      return TMDB_KEY_PROBLEM.UNREACHABLE;
    }
  };
