import { LOOPBACK } from '../domain/runtime';
import { generateSecrets, type SelfhostSettings } from '../domain/settings';

import { buildApiEnvironment, buildSiteEnvironment, databaseUrl } from './service-environment';

const UPLOADS_DIR = '/data/uploads';

const settings = (overrides: Partial<SelfhostSettings> = {}): SelfhostSettings => ({
  tmdbApiKey: 'tmdb',
  siteUrl: 'http://192.168.1.10:8080',
  secrets: generateSecrets((bytes) => 'a'.repeat(bytes * 2)),
  ...overrides,
});

describe('service environments', () => {
  it('passes optional provider keys to the API only when they are set', () => {
    expect(buildApiEnvironment(settings(), UPLOADS_DIR)).not.toHaveProperty('TRAKT_CLIENT_ID');
    expect(buildApiEnvironment(settings(), UPLOADS_DIR)).not.toHaveProperty('OMDB_API_KEY');
    expect(buildApiEnvironment(settings(), UPLOADS_DIR)).not.toHaveProperty('MDBLIST_API_KEY');
    expect(
      buildApiEnvironment(
        settings({ traktClientId: 'trakt', omdbApiKey: 'omdb', mdblistApiKey: 'mdblist' }),
        UPLOADS_DIR,
      ),
    ).toMatchObject({
      TRAKT_CLIENT_ID: 'trakt',
      OMDB_API_KEY: 'omdb',
      MDBLIST_API_KEY: 'mdblist',
    });
  });

  it('keeps the API on the loopback interface and shares the revalidation secret with the site', () => {
    const api = buildApiEnvironment(settings(), UPLOADS_DIR);
    const site = buildSiteEnvironment(settings());

    expect(api.API_LISTEN_HOST).toBe(LOOPBACK);
    expect(api.WEB_REVALIDATE_SECRET).toBe(site.REVALIDATE_SECRET);
    expect(site.API_INTERNAL_URL).toBe(`http://${LOOPBACK}:${api.PORT}`);
  });

  it('shares a derived internal API secret between the site and the API', () => {
    const api = buildApiEnvironment(settings(), UPLOADS_DIR);
    const site = buildSiteEnvironment(settings());

    expect(api.INTERNAL_API_SECRET).toHaveLength(64);
    expect(site.INTERNAL_API_SECRET).toBe(api.INTERNAL_API_SECRET);
    expect(api.INTERNAL_API_SECRET).not.toBe(api.WEB_REVALIDATE_SECRET);
  });

  it('runs the API with the self-host profile, so cached documents stay within their budget', () => {
    expect(buildApiEnvironment(settings(), UPLOADS_DIR).RATINGO_PROFILE).toBe('selfhost');
  });

  it('keeps uploaded posters and backdrops on the data volume', () => {
    expect(buildApiEnvironment(settings(), UPLOADS_DIR).MEDIA_UPLOADS_DIR).toBe(UPLOADS_DIR);
  });

  it('escapes the database password in the connection string', () => {
    expect(databaseUrl('p@ss:/word')).toContain(`:${encodeURIComponent('p@ss:/word')}@`);
  });
});
