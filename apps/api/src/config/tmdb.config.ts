import { registerAs } from '@nestjs/config';

export const TMDB_DEFAULT_API_URL = 'https://api.themoviedb.org/3';
const TMDB_DEFAULT_IMAGE_URL = 'https://image.tmdb.org/t/p';

/**
 * TMDB Configuration namespace.
 * Best practice: Group related env vars into a typed object.
 */
export default registerAs('tmdb', () => ({
  apiUrl: process.env.TMDB_API_URL || TMDB_DEFAULT_API_URL,
  imageUrl: process.env.TMDB_IMAGE_URL || TMDB_DEFAULT_IMAGE_URL,
  apiKey: process.env.TMDB_API_KEY?.trim(),
}));
