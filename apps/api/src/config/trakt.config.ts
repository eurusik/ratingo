import { registerAs } from '@nestjs/config';

export const TRAKT_DEFAULT_API_URL = 'https://api.trakt.tv';

export const TRAKT_CLIENT_ID_ENV = 'TRAKT_CLIENT_ID';

export const TRAKT_DISABLED_REASON = `${TRAKT_CLIENT_ID_ENV} is not set`;

export const isTraktConfigured = (config: { clientId?: string }): boolean =>
  config.clientId !== undefined;

/**
 * Trakt API Configuration namespace.
 */
export default registerAs('trakt', () => ({
  clientId: process.env[TRAKT_CLIENT_ID_ENV]?.trim() || undefined,
  apiUrl: process.env.TRAKT_API_URL || TRAKT_DEFAULT_API_URL,
  userAgent: process.env.TRAKT_USER_AGENT || 'Ratingo/1.0.0',
}));
