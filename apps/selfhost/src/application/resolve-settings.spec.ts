import { generateSecrets, type SelfhostSettings } from '../domain/settings';

import { type SettingsStore, type SetupRequest } from './ports';
import {
  DEFAULT_SITE_URL,
  InvalidSiteUrlError,
  resolveSettings,
  SETTINGS_SOURCE,
} from './resolve-settings';

const randomHex = (bytes: number) => 'f'.repeat(bytes * 2);

const memoryStore = (initial: SelfhostSettings | null = null) => {
  let saved = initial;
  const store: SettingsStore & { write: jest.Mock } = {
    read: () => Promise.resolve(saved),
    write: jest.fn((settings: SelfhostSettings) => {
      saved = settings;
      return Promise.resolve();
    }),
  };
  return store;
};

const stored: SelfhostSettings = {
  tmdbApiKey: 'stored-tmdb',
  traktClientId: 'stored-trakt',
  siteUrl: 'http://192.168.1.10:8080',
  secrets: generateSecrets((bytes) => 'a'.repeat(bytes * 2)),
};

const neverAsked = () => Promise.reject(new Error('the setup page should not open'));

describe('resolveSettings', () => {
  it('reuses stored settings and their secrets without asking', async () => {
    const store = memoryStore(stored);

    const result = await resolveSettings({ store, env: {}, randomHex, requestSetup: neverAsked });

    expect(result).toEqual({ settings: stored, source: SETTINGS_SOURCE.STORED });
    expect(store.write).not.toHaveBeenCalled();
  });

  it('lets environment values replace stored ones and keeps everything else', async () => {
    const store = memoryStore(stored);

    const { settings } = await resolveSettings({
      store,
      env: { TMDB_API_KEY: 'env-tmdb', SITE_URL: 'https://ratingo.example.org/' },
      randomHex,
      requestSetup: neverAsked,
    });

    expect(settings).toEqual({
      ...stored,
      tmdbApiKey: 'env-tmdb',
      siteUrl: 'https://ratingo.example.org',
    });
    expect(store.write).toHaveBeenCalledWith(settings);
  });

  it.each([
    ['OMDB_API_KEY', 'omdbApiKey'],
    ['MDBLIST_API_KEY', 'mdblistApiKey'],
  ] as const)('adds %s from the environment to stored settings', async (variable, key) => {
    const { settings } = await resolveSettings({
      store: memoryStore(stored),
      env: { [variable]: 'from-env' },
      randomHex,
      requestSetup: neverAsked,
    });

    expect(settings).toEqual({ ...stored, [key]: 'from-env' });
  });

  it('starts from environment variables alone and generates the secrets once', async () => {
    const store = memoryStore();

    const result = await resolveSettings({
      store,
      env: { TMDB_API_KEY: 'env-tmdb', SITE_URL: ' ' },
      randomHex,
      requestSetup: neverAsked,
    });

    expect(result.source).toBe(SETTINGS_SOURCE.ENVIRONMENT);
    expect(result.settings.siteUrl).toBe(DEFAULT_SITE_URL);
    expect(result.settings.secrets.ACCESS_TOKEN_SECRET).toBe(randomHex(32));
    expect(store.write).toHaveBeenCalledWith(result.settings);
  });

  it('opens the setup page when there is no TMDB key yet', async () => {
    const store = memoryStore();
    const answer: SetupRequest = {
      keys: { tmdbApiKey: 'typed-tmdb', omdbApiKey: 'typed-omdb' },
      siteUrl: 'http://ratingo.local:8080',
    };

    const result = await resolveSettings({
      store,
      env: { TRAKT_CLIENT_ID: 'env-trakt-without-tmdb' },
      randomHex,
      requestSetup: () => Promise.resolve(answer),
    });

    expect(result.source).toBe(SETTINGS_SOURCE.SETUP_PAGE);
    expect(result.settings).toMatchObject({
      ...answer.keys,
      traktClientId: 'env-trakt-without-tmdb',
      siteUrl: answer.siteUrl,
    });
    expect(store.write).toHaveBeenCalledWith(result.settings);
  });

  it('writes nothing when the setup page fails', async () => {
    const store = memoryStore();

    await expect(
      resolveSettings({
        store,
        env: {},
        randomHex,
        requestSetup: () => Promise.reject(new Error('port is taken')),
      }),
    ).rejects.toThrow('port is taken');
    expect(store.write).not.toHaveBeenCalled();
  });

  it('refuses a SITE_URL that is not an http(s) address', async () => {
    await expect(
      resolveSettings({
        store: memoryStore(stored),
        env: { SITE_URL: 'ratingo.local' },
        randomHex,
        requestSetup: neverAsked,
      }),
    ).rejects.toThrow(InvalidSiteUrlError);
  });
});
