import { createHmac } from 'node:crypto';

import {
  ALL_INTERFACES,
  API_PORT,
  LOOPBACK,
  POSTGRES_DATABASE,
  POSTGRES_PORT,
  POSTGRES_USER,
  PUBLIC_PORT,
  REDIS_PORT,
} from '../domain/runtime';
import { type OPTIONAL_PROVIDER_KEYS, type SelfhostSettings } from '../domain/settings';

export type ProcessEnvironment = Record<string, string>;

export const databaseUrl = (password: string): string =>
  `postgres://${POSTGRES_USER}:${encodeURIComponent(password)}@${LOOPBACK}:${POSTGRES_PORT}/${POSTGRES_DATABASE}`;

const withOptional = (
  env: ProcessEnvironment,
  key: string,
  value: string | undefined,
): ProcessEnvironment => (value ? { ...env, [key]: value } : env);

const internalApiSecret = (settings: SelfhostSettings): string =>
  createHmac('sha256', settings.secrets.WEB_REVALIDATE_SECRET)
    .update('ratingo-internal-api')
    .digest('hex');

type OptionalProviderKey = (typeof OPTIONAL_PROVIDER_KEYS)[number];

const OPTIONAL_API_KEYS: ReadonlyArray<readonly [name: string, key: OptionalProviderKey]> = [
  ['TRAKT_CLIENT_ID', 'traktClientId'],
  ['OMDB_API_KEY', 'omdbApiKey'],
  ['MDBLIST_API_KEY', 'mdblistApiKey'],
];

const QUIET_TELEMETRY: ProcessEnvironment = {
  OTEL_SDK_DISABLED: 'true',
  NEXT_TELEMETRY_DISABLED: '1',
};

export const buildApiEnvironment = (
  settings: SelfhostSettings,
  uploadsDir: string,
): ProcessEnvironment => {
  const { secrets } = settings;
  const base: ProcessEnvironment = {
    ...QUIET_TELEMETRY,
    NODE_ENV: 'production',
    APP_ROLE: 'all',
    RATINGO_PROFILE: 'selfhost',
    API_LISTEN_HOST: LOOPBACK,
    PORT: String(API_PORT),
    DATABASE_URL: databaseUrl(secrets.POSTGRES_PASSWORD),
    REDIS_URL: `redis://${LOOPBACK}:${REDIS_PORT}`,
    TMDB_API_KEY: settings.tmdbApiKey,
    ACCESS_TOKEN_SECRET: secrets.ACCESS_TOKEN_SECRET,
    REFRESH_TOKEN_SECRET: secrets.REFRESH_TOKEN_SECRET,
    OAUTH_STATE_SECRET: secrets.OAUTH_STATE_SECRET,
    OAUTH_EXCHANGE_CODE_PEPPER: secrets.OAUTH_EXCHANGE_CODE_PEPPER,
    WEB_REVALIDATE_ORIGIN: `http://${LOOPBACK}:${PUBLIC_PORT}`,
    WEB_REVALIDATE_SECRET: secrets.WEB_REVALIDATE_SECRET,
    INTERNAL_API_SECRET: internalApiSecret(settings),
    MEDIA_UPLOADS_DIR: uploadsDir,
  };
  return OPTIONAL_API_KEYS.reduce(
    (environment, [name, key]) => withOptional(environment, name, settings[key]),
    base,
  );
};

export const buildSiteEnvironment = (settings: SelfhostSettings): ProcessEnvironment => ({
  ...QUIET_TELEMETRY,
  NODE_ENV: 'production',
  HOSTNAME: ALL_INTERFACES,
  PORT: String(PUBLIC_PORT),
  API_INTERNAL_URL: `http://${LOOPBACK}:${API_PORT}`,
  REVALIDATE_SECRET: settings.secrets.WEB_REVALIDATE_SECRET,
  INTERNAL_API_SECRET: internalApiSecret(settings),
});

export const buildMigrationEnvironment = (settings: SelfhostSettings): ProcessEnvironment => ({
  NODE_ENV: 'production',
  DATABASE_URL: databaseUrl(settings.secrets.POSTGRES_PASSWORD),
});
