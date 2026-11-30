import { registerAs } from '@nestjs/config';

export const OMDB_DEFAULT_API_URL = 'https://www.omdbapi.com';

export const OMDB_DISABLED_REASON = 'OMDB_API_KEY is not set';

/**
 * OMDb API Configuration namespace.
 */
export default registerAs('omdb', () => ({
  apiKey: process.env.OMDB_API_KEY?.trim() || undefined,
  apiUrl: process.env.OMDB_API_URL || OMDB_DEFAULT_API_URL,
}));
