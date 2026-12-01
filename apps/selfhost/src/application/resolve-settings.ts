import { PUBLIC_PORT } from '../domain/runtime';
import {
  blankToUndefined,
  generateSecrets,
  normalizeSiteUrl,
  OPTIONAL_PROVIDER_KEYS,
  type ProviderKeys,
  type SelfhostSettings,
} from '../domain/settings';

import { type Environment, type SettingsStore, type SetupPrompt } from './ports';

export interface ResolveSettingsDeps {
  store: SettingsStore;
  env: Environment;
  randomHex: (bytes: number) => string;
  requestSetup: SetupPrompt;
}

export const SETTINGS_SOURCE = {
  STORED: 'stored',
  ENVIRONMENT: 'environment',
  SETUP_PAGE: 'setup_page',
} as const;

export type SettingsSource = (typeof SETTINGS_SOURCE)[keyof typeof SETTINGS_SOURCE];

export const DEFAULT_SITE_URL = `http://localhost:${PUBLIC_PORT}`;

export class InvalidSiteUrlError extends Error {
  constructor(value: string) {
    super(`SITE_URL must be an http(s) address without quotes or spaces, got "${value}"`);
    this.name = 'InvalidSiteUrlError';
  }
}

const siteUrlFromEnv = (env: Environment): string | undefined => {
  const value = blankToUndefined(env.SITE_URL);
  if (!value) return undefined;
  const siteUrl = normalizeSiteUrl(value);
  if (!siteUrl) throw new InvalidSiteUrlError(value);
  return siteUrl;
};

const keysFromEnv = (env: Environment): Partial<ProviderKeys> => {
  const keys: Partial<ProviderKeys> = {};
  const tmdbApiKey = blankToUndefined(env.TMDB_API_KEY);
  const traktClientId = blankToUndefined(env.TRAKT_CLIENT_ID);
  const omdbApiKey = blankToUndefined(env.OMDB_API_KEY);
  const mdblistApiKey = blankToUndefined(env.MDBLIST_API_KEY);
  if (tmdbApiKey) keys.tmdbApiKey = tmdbApiKey;
  if (traktClientId) keys.traktClientId = traktClientId;
  if (omdbApiKey) keys.omdbApiKey = omdbApiKey;
  if (mdblistApiKey) keys.mdblistApiKey = mdblistApiKey;
  return keys;
};

const definedOnly = (keys: ProviderKeys): Partial<ProviderKeys> =>
  Object.fromEntries(Object.entries(keys).filter(([, value]) => value !== undefined));

const sameSettings = (a: SelfhostSettings, b: SelfhostSettings): boolean =>
  a.tmdbApiKey === b.tmdbApiKey &&
  a.siteUrl === b.siteUrl &&
  OPTIONAL_PROVIDER_KEYS.every((key) => a[key] === b[key]);

const reconcileStored = async (
  stored: SelfhostSettings,
  envKeys: Partial<ProviderKeys>,
  envSiteUrl: string | undefined,
  store: SettingsStore,
): Promise<SelfhostSettings> => {
  const settings: SelfhostSettings = {
    ...stored,
    ...envKeys,
    siteUrl: envSiteUrl ?? stored.siteUrl,
  };
  if (!sameSettings(settings, stored)) await store.write(settings);
  return settings;
};

const createSettings = async (
  keys: ProviderKeys,
  siteUrl: string,
  { store, randomHex }: ResolveSettingsDeps,
): Promise<SelfhostSettings> => {
  const settings: SelfhostSettings = { ...keys, siteUrl, secrets: generateSecrets(randomHex) };
  await store.write(settings);
  return settings;
};

export const resolveSettings = async (
  deps: ResolveSettingsDeps,
): Promise<{ settings: SelfhostSettings; source: SettingsSource }> => {
  const envKeys = keysFromEnv(deps.env);
  const envSiteUrl = siteUrlFromEnv(deps.env);
  const stored = await deps.store.read();

  if (stored) {
    const settings = await reconcileStored(stored, envKeys, envSiteUrl, deps.store);
    return { settings, source: SETTINGS_SOURCE.STORED };
  }

  if (envKeys.tmdbApiKey) {
    const keys: ProviderKeys = { ...envKeys, tmdbApiKey: envKeys.tmdbApiKey };
    const settings = await createSettings(keys, envSiteUrl ?? DEFAULT_SITE_URL, deps);
    return { settings, source: SETTINGS_SOURCE.ENVIRONMENT };
  }

  const answer = await deps.requestSetup();
  const keys: ProviderKeys = {
    ...envKeys,
    ...definedOnly(answer.keys),
    tmdbApiKey: answer.keys.tmdbApiKey,
  };
  const settings = await createSettings(keys, envSiteUrl ?? answer.siteUrl, deps);
  return { settings, source: SETTINGS_SOURCE.SETUP_PAGE };
};
