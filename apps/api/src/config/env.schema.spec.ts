import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { type AppRole } from '../common/runtime/app-role';

import { buildEnvSchema, KNOWN_PLACEHOLDER_SECRETS } from './env.schema';

const ENV_EXAMPLE: Record<string, string> = Object.fromEntries(
  readFileSync(join(__dirname, '../../.env.example'), 'utf8')
    .split('\n')
    .map((line) => line.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter((match): match is RegExpMatchArray => match !== null)
    .map(([, key, value]) => [key, value]),
);

const AUTH_SECRET_KEYS = [
  'ACCESS_TOKEN_SECRET',
  'REFRESH_TOKEN_SECRET',
  'OAUTH_STATE_SECRET',
  'OAUTH_EXCHANGE_CODE_PEPPER',
];

const BASE_ENV = {
  DATABASE_URL: 'postgres://localhost:5432/ratingo',
  TMDB_API_KEY: 'tmdb',
  TRAKT_CLIENT_ID: 'trakt-id',
  OMDB_API_KEY: 'omdb',
};

const JWT_SECRETS = {
  ACCESS_TOKEN_SECRET: 'a'.repeat(32),
  REFRESH_TOKEN_SECRET: 'r'.repeat(32),
};

const validate = (role: AppRole, env: Record<string, string>) =>
  buildEnvSchema(role).validate(env, { allowUnknown: true, abortEarly: true });

describe('buildEnvSchema', () => {
  it.each<AppRole>(['api', 'worker', 'all'])(
    'role "%s" starts with only a TMDB key, Trakt and OMDb unset or empty',
    (role) => {
      const tmdbOnly = {
        DATABASE_URL: BASE_ENV.DATABASE_URL,
        TMDB_API_KEY: 'tmdb',
        ...JWT_SECRETS,
      };

      expect(validate(role, tmdbOnly).error).toBeUndefined();
      expect(
        validate(role, { ...tmdbOnly, TRAKT_CLIENT_ID: '', OMDB_API_KEY: '' }).error,
      ).toBeUndefined();
      expect(validate(role, { ...JWT_SECRETS, DATABASE_URL: 'x' }).error?.message).toMatch(
        /TMDB_API_KEY/,
      );
    },
  );

  it('takes a push reply wait from 0 to 60 whole minutes or none', () => {
    const errorFor = (wait: string) =>
      validate('worker', { ...BASE_ENV, PUSH_REPLY_WAIT_MINUTES: wait }).error?.message;

    for (const wait of ['', '0', '1', '60']) expect(errorFor(wait)).toBeUndefined();
    for (const wait of ['-1', '61', '1.5', 'five']) {
      expect(errorFor(wait)).toMatch(/PUSH_REPLY_WAIT_MINUTES/);
    }
  });

  it.each<AppRole>(['api', 'all'])('role "%s" requires the JWT secrets', (role) => {
    expect(validate(role, BASE_ENV).error?.message).toMatch(/ACCESS_TOKEN_SECRET/);
    expect(validate(role, { ...BASE_ENV, ...JWT_SECRETS }).error).toBeUndefined();
  });

  it.each<AppRole>(['api', 'all'])('role "%s" requires the OAuth secrets in production', (role) => {
    const { error } = validate(role, { ...BASE_ENV, ...JWT_SECRETS, NODE_ENV: 'production' });
    expect(error?.message).toMatch(/OAUTH_STATE_SECRET/);
  });

  it('role "api" applies the auth and throttle defaults', () => {
    const { value } = validate('api', { ...BASE_ENV, ...JWT_SECRETS });
    expect(value).toMatchObject({
      ACCESS_TOKEN_TTL: '15m',
      REFRESH_TOKEN_TTL: '7d',
      BCRYPT_SALT_ROUNDS: 12,
      THROTTLE_LIMIT: 600,
      PORT: 3001,
    });
  });

  it('role "worker" boots without JWT or OAuth secrets, even in production', () => {
    const { error, value } = validate('worker', { ...BASE_ENV, NODE_ENV: 'production' });
    expect(error).toBeUndefined();
    expect(value).not.toHaveProperty('THROTTLE_LIMIT');
    expect(value).not.toHaveProperty('PORT');
  });

  it.each<AppRole>(['api', 'worker', 'all'])('role "%s" still requires DATABASE_URL', (role) => {
    const { DATABASE_URL: _omitted, ...env } = BASE_ENV;
    expect(validate(role, { ...env, ...JWT_SECRETS }).error?.message).toMatch(/DATABASE_URL/);
  });

  it('accepts only "true" or "false" for CORS_ALLOW_VERCEL_PREVIEWS', () => {
    const env = { ...BASE_ENV, ...JWT_SECRETS };
    expect(validate('api', { ...env, CORS_ALLOW_VERCEL_PREVIEWS: 'true' }).error).toBeUndefined();
    expect(validate('api', { ...env, CORS_ALLOW_VERCEL_PREVIEWS: 'yes' }).error?.message).toMatch(
      /CORS_ALLOW_VERCEL_PREVIEWS/,
    );
  });

  it('accepts OAUTH_RETURN_ORIGINS only as a comma-separated list of origins', () => {
    const env = { ...BASE_ENV, ...JWT_SECRETS };
    const withOrigins = (value: string) => validate('api', { ...env, OAUTH_RETURN_ORIGINS: value });

    expect(withOrigins('https://dev.ratingo.top').error).toBeUndefined();
    expect(
      withOrigins('https://dev.ratingo.top, http://localhost:3002,https://admin.ratingo.top').error,
    ).toBeUndefined();
    [
      'dev.ratingo.top',
      'https://dev.ratingo.top/',
      'https://a.test,,https://b.test',
      'https://Dev.ratingo.top',
      'https://dev.ratingo.top?x=1',
    ].forEach((value) => expect(withOrigins(value).error?.message).toMatch(/OAUTH_RETURN_ORIGINS/));
  });

  it('accepts only https OAUTH_RETURN_ORIGINS in production', () => {
    const prodEnv = {
      ...BASE_ENV,
      ...JWT_SECRETS,
      NODE_ENV: 'production',
      OAUTH_STATE_SECRET: 's'.repeat(32),
      OAUTH_EXCHANGE_CODE_PEPPER: 'p'.repeat(32),
    };
    const withOrigins = (value: string) =>
      validate('api', { ...prodEnv, OAUTH_RETURN_ORIGINS: value });

    expect(withOrigins('https://admin.ratingo.top').error).toBeUndefined();
    expect(withOrigins('https://admin.ratingo.top,http://localhost:3000').error?.message).toMatch(
      /OAUTH_RETURN_ORIGINS/,
    );
  });

  it.each(AUTH_SECRET_KEYS)('ships %s empty in .env.example so no copy shares a secret', (key) => {
    expect(ENV_EXAMPLE).toHaveProperty(key, '');
  });

  it('refuses to boot with the .env.example TMDB key placeholder', () => {
    expect(ENV_EXAMPLE.TMDB_API_KEY).toBeTruthy();
    const { error } = validate('api', {
      ...BASE_ENV,
      ...JWT_SECRETS,
      TMDB_API_KEY: ENV_EXAMPLE.TMDB_API_KEY,
    });
    expect(error?.message).toMatch(/TMDB_API_KEY.*placeholder from \.env\.example/);
  });

  it.each([
    'ACCESS_TOKEN_SECRET',
    'REFRESH_TOKEN_SECRET',
    'OAUTH_STATE_SECRET',
    'OAUTH_EXCHANGE_CODE_PEPPER',
    'WEB_REVALIDATE_SECRET',
    'INTERNAL_API_SECRET',
  ])('rejects any known placeholder as %s, even with surrounding whitespace', (key) => {
    KNOWN_PLACEHOLDER_SECRETS.forEach((placeholder) => {
      const { error } = validate('api', {
        ...BASE_ENV,
        ...JWT_SECRETS,
        [key]: ` ${placeholder}\n`,
      });
      expect(error?.message).toMatch(new RegExp(`${key}.*placeholder from \\.env\\.example`));
    });
  });

  it('rejects an INTERNAL_API_SECRET shorter than 32 characters', () => {
    const { error } = validate('api', {
      ...BASE_ENV,
      ...JWT_SECRETS,
      INTERNAL_API_SECRET: 'short',
    });
    expect(error?.message).toMatch(/INTERNAL_API_SECRET/);
  });

  it('treats a whitespace-only secret as missing', () => {
    const { error } = validate('api', {
      ...BASE_ENV,
      ...JWT_SECRETS,
      ACCESS_TOKEN_SECRET: ' '.repeat(40),
    });
    expect(error?.message).toMatch(/ACCESS_TOKEN_SECRET.*required/);
  });

  it('treats an empty required secret as missing', () => {
    const { error } = validate('api', { ...BASE_ENV, ...JWT_SECRETS, ACCESS_TOKEN_SECRET: '' });
    expect(error?.message).toMatch(/ACCESS_TOKEN_SECRET.*required/);
  });

  it('treats empty optional values as unset', () => {
    const { error, value } = validate('api', {
      ...BASE_ENV,
      ...JWT_SECRETS,
      REDIS_URL: '',
      MDBLIST_API_KEY: '',
      MDBLIST_API_URL: '',
      WEB_REVALIDATE_ORIGIN: '',
      WEB_REVALIDATE_SECRET: '',
      OAUTH_STATE_SECRET: '',
      OAUTH_EXCHANGE_CODE_PEPPER: '',
      CORS_ALLOW_VERCEL_PREVIEWS: '',
      OAUTH_RETURN_ORIGINS: '',
      OAUTH_ALLOW_VERCEL_PREVIEWS: '',
      INTERNAL_API_SECRET: '',
    });
    expect(error).toBeUndefined();
    expect(value.REDIS_URL).toBeUndefined();
    expect(value.INTERNAL_API_SECRET).toBeUndefined();
    expect(value.MDBLIST_API_KEY).toBeUndefined();
  });

  it('still requires the OAuth secrets in production when they are empty', () => {
    const { error } = validate('api', {
      ...BASE_ENV,
      ...JWT_SECRETS,
      NODE_ENV: 'production',
      OAUTH_STATE_SECRET: '',
    });
    expect(error?.message).toMatch(/OAUTH_STATE_SECRET.*required/);
  });

  it('forbids OAUTH_ALLOW_VERCEL_PREVIEWS=true in production', () => {
    const env = { ...BASE_ENV, ...JWT_SECRETS };
    const prodEnv = {
      ...env,
      NODE_ENV: 'production',
      OAUTH_STATE_SECRET: 's'.repeat(32),
      OAUTH_EXCHANGE_CODE_PEPPER: 'p'.repeat(32),
    };

    expect(validate('api', { ...env, OAUTH_ALLOW_VERCEL_PREVIEWS: 'true' }).error).toBeUndefined();
    expect(validate('api', { ...env, OAUTH_ALLOW_VERCEL_PREVIEWS: 'yes' }).error?.message).toMatch(
      /OAUTH_ALLOW_VERCEL_PREVIEWS/,
    );
    expect(
      validate('api', { ...prodEnv, OAUTH_ALLOW_VERCEL_PREVIEWS: 'false' }).error,
    ).toBeUndefined();
    expect(
      validate('api', { ...prodEnv, OAUTH_ALLOW_VERCEL_PREVIEWS: 'true' }).error?.message,
    ).toMatch(/OAUTH_ALLOW_VERCEL_PREVIEWS/);
  });
});
