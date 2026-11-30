import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { type SettingsStore } from '../application/ports';
import { isMissing, isRecord } from './files';
import { OPTIONAL_PROVIDER_KEYS, SECRET_NAMES, type SelfhostSettings } from '../domain/settings';

const OWNER_ONLY = 0o600;
const SETTINGS_FILE_NAME = 'settings.json';

export class CorruptSettingsError extends Error {
  constructor(path: string, reason: string) {
    super(`${path} is not a valid Ratingo settings file (${reason}). Fix or remove it.`);
    this.name = 'CorruptSettingsError';
  }
}

const isOptionalString = (value: unknown): boolean =>
  value === undefined || typeof value === 'string';

const isSettings = (value: unknown): value is SelfhostSettings =>
  isRecord(value) &&
  typeof value.tmdbApiKey === 'string' &&
  typeof value.siteUrl === 'string' &&
  OPTIONAL_PROVIDER_KEYS.every((key) => isOptionalString(value[key])) &&
  isRecord(value.secrets) &&
  SECRET_NAMES.every(
    (name) => typeof (value.secrets as Record<string, unknown>)[name] === 'string',
  );

export class SettingsFile implements SettingsStore {
  constructor(private readonly path: string) {}

  static inDataDir(dataDir: string): SettingsFile {
    return new SettingsFile(join(dataDir, SETTINGS_FILE_NAME));
  }

  async read(): Promise<SelfhostSettings | null> {
    let raw: string;
    try {
      raw = await readFile(this.path, 'utf8');
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      throw new CorruptSettingsError(
        this.path,
        error instanceof Error ? error.message : 'not JSON',
      );
    }
    if (!isSettings(parsed)) throw new CorruptSettingsError(this.path, 'fields are missing');
    return parsed;
  }

  async write(settings: SelfhostSettings): Promise<void> {
    await mkdir(dirname(this.path), { recursive: true });
    const temporary = `${this.path}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, `${JSON.stringify(settings, null, 2)}\n`, {
        mode: OWNER_ONLY,
        flag: 'wx',
      });
      await rename(temporary, this.path);
    } finally {
      await rm(temporary, { force: true });
    }
  }
}
