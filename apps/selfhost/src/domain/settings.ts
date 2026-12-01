export const SECRET_NAMES = [
  'ACCESS_TOKEN_SECRET',
  'REFRESH_TOKEN_SECRET',
  'OAUTH_STATE_SECRET',
  'OAUTH_EXCHANGE_CODE_PEPPER',
  'WEB_REVALIDATE_SECRET',
  'POSTGRES_PASSWORD',
] as const;

export type SecretName = (typeof SECRET_NAMES)[number];

export type Secrets = Record<SecretName, string>;

export const SECRET_BYTES = 32;

export interface ProviderKeys {
  tmdbApiKey: string;
  traktClientId?: string;
  omdbApiKey?: string;
  mdblistApiKey?: string;
}

export const OPTIONAL_PROVIDER_KEYS = ['traktClientId', 'omdbApiKey', 'mdblistApiKey'] as const;

export interface SelfhostSettings extends ProviderKeys {
  siteUrl: string;
  secrets: Secrets;
}

export const generateSecrets = (randomHex: (bytes: number) => string): Secrets => {
  const secrets = {} as Secrets;
  for (const name of SECRET_NAMES) secrets[name] = randomHex(SECRET_BYTES);
  return secrets;
};

const TRAILING_SLASHES = /\/+$/;
const UNSAFE_IN_PAGE_SOURCE = /['"`<>\\\s]/;
const WEB_PROTOCOLS = new Set(['http:', 'https:']);

export const normalizeSiteUrl = (input: string): string | null => {
  const trimmed = input.trim();
  if (!trimmed || UNSAFE_IN_PAGE_SOURCE.test(trimmed)) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (!WEB_PROTOCOLS.has(url.protocol)) return null;
  if (url.username || url.password || url.search || url.hash) return null;
  return `${url.origin}${url.pathname}`.replace(TRAILING_SLASHES, '');
};

export const blankToUndefined = (value: string | undefined): string | undefined =>
  value?.trim() || undefined;

export const readProviderKeys = (source: Partial<ProviderKeys>): ProviderKeys | null => {
  const tmdbApiKey = blankToUndefined(source.tmdbApiKey);
  if (!tmdbApiKey) return null;
  return {
    tmdbApiKey,
    traktClientId: blankToUndefined(source.traktClientId),
    omdbApiKey: blankToUndefined(source.omdbApiKey),
    mdblistApiKey: blankToUndefined(source.mdblistApiKey),
  };
};
