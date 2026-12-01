import { readFile, rm, writeFile } from 'node:fs/promises';

import { type RestoreRequests } from '../application/ports';

import { giveTo, isMissing, OWNER_ONLY_FILE } from './files';
import { type ServiceAccount } from './service-account';

export class RestoreRequestFile implements RestoreRequests {
  constructor(
    private readonly path: string,
    private readonly account: ServiceAccount,
  ) {}

  async read(): Promise<string | null> {
    try {
      const backupName = (await readFile(this.path, 'utf8')).trim();
      return backupName === '' ? null : backupName;
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  }

  async write(backupName: string): Promise<void> {
    await writeFile(this.path, `${backupName}\n`, { mode: OWNER_ONLY_FILE });
    await giveTo(this.account, this.path);
  }

  async clear(): Promise<void> {
    await rm(this.path, { force: true });
  }
}
