import { readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { generateSecrets, type SelfhostSettings } from '../domain/settings';

import { CorruptSettingsError, SettingsFile } from './settings-file';
import { withTempDir } from '../test-support/testing';

const OWNER_ONLY = 0o600;
const PERMISSION_BITS = 0o777;

const settings: SelfhostSettings = {
  tmdbApiKey: 'tmdb',
  omdbApiKey: 'omdb',
  siteUrl: 'http://ratingo.local:8080',
  secrets: generateSecrets((bytes) => 'b'.repeat(bytes * 2)),
};

describe('SettingsFile', () => {
  it('returns nothing before the first save', () =>
    withTempDir(async (dir) => {
      expect(await SettingsFile.inDataDir(dir).read()).toBeNull();
    }));

  it('reads back what it saved, readable only by the owner, with no temporary file left', () =>
    withTempDir(async (dir) => {
      const file = SettingsFile.inDataDir(join(dir, 'data'));

      await file.write(settings);
      await file.write({ ...settings, tmdbApiKey: 'changed' });

      expect(await file.read()).toEqual({ ...settings, tmdbApiKey: 'changed' });
      expect(await readdir(join(dir, 'data'))).toEqual(['settings.json']);
      const { mode } = await stat(join(dir, 'data', 'settings.json'));
      expect(mode & PERMISSION_BITS).toBe(OWNER_ONLY);
    }));

  it.each([
    ['broken JSON', '{"tmdbApiKey":'],
    ['missing secrets', JSON.stringify({ tmdbApiKey: 'tmdb', siteUrl: 'http://x' })],
    ['a wrong optional key', JSON.stringify({ ...settings, traktClientId: 42 })],
  ])('refuses %s and names the file', (_case, content) =>
    withTempDir(async (dir) => {
      await writeFile(join(dir, 'settings.json'), content);

      await expect(SettingsFile.inDataDir(dir).read()).rejects.toThrow(CorruptSettingsError);
      await expect(SettingsFile.inDataDir(dir).read()).rejects.toThrow('settings.json');
    }),
  );
});
