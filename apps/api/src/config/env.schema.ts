import * as Joi from 'joi';

import { type AppRole, runsHttp } from '../common/runtime/app-role';
import { RATINGO_PROFILE_VALUES } from '../common/runtime/ratingo-profile';
import { PEOPLE_DOCS_READ_MODE_VALUES } from '../modules/people/domain/constants/person-document.constants';

/**
 * Duration format regex for TTL validation (e.g., 15m, 7d, 1h, 30s, 100ms).
 */
const DURATION_RE = /^\d+\s*(ms|s|m|h|d)$/i;

const originListPattern = (scheme: string): RegExp => {
  const origin = String.raw`${scheme}:\/\/[a-z0-9.-]+(:\d+)?`;
  return new RegExp(`^${origin}(\\s*,\\s*${origin})*$`);
};
const ORIGIN_LIST_RE = originListPattern('https?');
const HTTPS_ORIGIN_LIST_RE = originListPattern('https');

export const KNOWN_PLACEHOLDER_SECRETS = [
  'your-access-secret-min-32-chars-long',
  'your-refresh-secret-min-32-chars-long',
  'your-oauth-state-secret-min-32-chars-long',
  'your-oauth-exchange-pepper-min-32-chars',
] as const;

const TMDB_API_KEY_PLACEHOLDER = 'your_tmdb_api_key';

const secretString = () =>
  Joi.string()
    .trim()
    .empty('')
    .min(32)
    .invalid(...KNOWN_PLACEHOLDER_SECRETS)
    .messages({
      'any.invalid':
        '{{#label}} is the placeholder from .env.example; generate a random value, e.g. openssl rand -hex 32',
    });

const optionalString = () => Joi.string().empty('');

const sharedEnvKeys = {
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),

  // Database
  DATABASE_URL: Joi.string().required(),

  // Redis (BullMQ)
  REDIS_URL: optionalString().uri().optional(),
  REDIS_HOST: Joi.string().default('localhost'),
  REDIS_PORT: Joi.number().default(6379),

  // TMDB
  TMDB_API_KEY: Joi.string()
    .trim()
    .empty('')
    .required()
    .invalid(TMDB_API_KEY_PLACEHOLDER)
    .messages({
      'any.invalid':
        '{{#label}} is the placeholder from .env.example; get a free key at https://www.themoviedb.org/settings/api',
    }),
  TMDB_API_URL: Joi.string().uri().default('https://api.themoviedb.org/3'),
  TMDB_IMAGE_URL: Joi.string().uri().default('https://image.tmdb.org/t/p'),

  TRAKT_CLIENT_ID: Joi.string().empty('').optional(),
  OMDB_API_KEY: Joi.string().empty('').optional(),

  // MDBList (optional — used only for the IMDb and Rotten Tomatoes ratings backfill;
  // pipeline no-ops when key is absent)
  MDBLIST_API_KEY: optionalString().optional(),
  MDBLIST_API_URL: optionalString().uri().optional(),

  PEOPLE_DOCS_READ: optionalString()
    .trim()
    .lowercase()
    .valid(...PEOPLE_DOCS_READ_MODE_VALUES)
    .optional(),
  PEOPLE_DOCS_SHADOW_SAMPLE: optionalString()
    .pattern(/^(0(\.\d+)?|1(\.0+)?)$/)
    .optional(),
  PEOPLE_UNFOLLOWED_ROWS_CLEANUP: optionalString().valid('true', 'false').optional(),
  PEOPLE_STUBS_SHADOW_SAMPLE: optionalString()
    .pattern(/^(0(\.\d+)?|1(\.0+)?)$/)
    .optional(),
  PEOPLE_STUB_CLEANUP: optionalString().valid('true', 'false').optional(),
  PEOPLE_STUB_BACKFILL_ON_START: optionalString().valid('true', 'false').optional(),
  FIXES_APPLY_ENABLED: optionalString().valid('true', 'false').optional(),
  OWN_IMAGE_BASE_URL: optionalString().uri().optional(),
  MEDIA_UPLOADS_DIR: optionalString().optional(),
  RATINGO_PROFILE: optionalString()
    .trim()
    .lowercase()
    .valid(...RATINGO_PROFILE_VALUES)
    .optional(),

  VAPID_PUBLIC_KEY: optionalString().optional(),
  VAPID_PRIVATE_KEY: optionalString().optional(),
  VAPID_SUBJECT: optionalString().optional(),
  PUSH_REPLY_WAIT_MINUTES: Joi.number().integer().min(0).max(60).empty('').optional(),

  WEB_REVALIDATE_ORIGIN: optionalString().uri().optional(),
  WEB_REVALIDATE_SECRET: secretString().optional(),
};

const httpEnvKeys = {
  // Server
  PORT: Joi.number().default(3001),
  API_LISTEN_HOST: Joi.alternatives()
    .try(Joi.string().ip(), Joi.string().hostname())
    .empty('')
    .optional(),

  // Auth (REQUIRED for security)
  ACCESS_TOKEN_SECRET: secretString().required(),
  REFRESH_TOKEN_SECRET: secretString().required(),
  ACCESS_TOKEN_TTL: Joi.string().pattern(DURATION_RE).default('15m'),
  REFRESH_TOKEN_TTL: Joi.string().pattern(DURATION_RE).default('7d'),
  BCRYPT_SALT_ROUNDS: Joi.number().default(12),
  // OAuth state/exchange secrets: required in production (auth.config.ts only has dev fallbacks)
  OAUTH_STATE_SECRET: secretString().when('NODE_ENV', {
    is: 'production',
    then: Joi.required(),
    otherwise: Joi.optional(),
  }),
  OAUTH_EXCHANGE_CODE_PEPPER: secretString().when('NODE_ENV', {
    is: 'production',
    then: Joi.required(),
    otherwise: Joi.optional(),
  }),

  // Rate Limiting
  THROTTLE_LIMIT: Joi.number().default(600),
  INTERNAL_API_SECRET: secretString().optional(),

  CORS_ALLOW_VERCEL_PREVIEWS: optionalString().valid('true', 'false').optional(),
  OAUTH_RETURN_ORIGINS: optionalString()
    .trim()
    .when('NODE_ENV', {
      is: 'production',
      then: Joi.string().pattern(HTTPS_ORIGIN_LIST_RE, 'https origin list'),
      otherwise: Joi.string().pattern(ORIGIN_LIST_RE, 'origin list'),
    })
    .optional(),
  OAUTH_ALLOW_VERCEL_PREVIEWS: optionalString()
    .when('NODE_ENV', {
      is: 'production',
      then: Joi.valid('false'),
      otherwise: Joi.valid('true', 'false'),
    })
    .optional(),
};

export const buildEnvSchema = (role: AppRole): Joi.ObjectSchema =>
  Joi.object({
    ...sharedEnvKeys,
    ...(runsHttp(role) ? httpEnvKeys : {}),
  });
