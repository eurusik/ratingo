import { chmod, mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';

import { type ArchivedBackup, type BackupArchive, type WriteDump } from '../application/ports';
import { IMPORTED, isBackupFileName, parseBackupFileName } from '../domain/backup';

import { giveTo, isMissing, OWNER_ONLY_DIR, OWNER_ONLY_FILE } from './files';
import { type ServiceAccount } from './service-account';

const PARTIAL_SUFFIX = '.partial';

export class BackupNotStoredError extends Error {
  constructor(path: string) {
    super(
      `${path} was written but is not there any more. Check the disk and run the backup again.`,
    );
    this.name = 'BackupNotStoredError';
  }
}

export class BackupDir implements BackupArchive {
  constructor(
    private readonly dir: string,
    private readonly account: ServiceAccount,
  ) {}

  async list(): Promise<ArchivedBackup[]> {
    const names = await this.fileNames();
    const found = await Promise.all(names.filter(isBackupFileName).map((name) => this.find(name)));
    return found.filter((backup): backup is ArchivedBackup => backup !== null);
  }

  async find(name: string): Promise<ArchivedBackup | null> {
    const fileName = basename(name);
    if (!isBackupFileName(fileName)) return null;
    const path = join(this.dir, fileName);
    try {
      const { size, mtime } = await stat(path);
      const own = parseBackupFileName(fileName);
      return {
        ...(own ?? { name: fileName, reason: IMPORTED, takenAt: mtime }),
        path,
        bytes: size,
      };
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  }

  async store(name: string, writeDump: WriteDump): Promise<ArchivedBackup> {
    await mkdir(this.dir, { recursive: true, mode: OWNER_ONLY_DIR });
    await giveTo(this.account, this.dir);
    const path = join(this.dir, basename(name));
    const partial = `${path}${PARTIAL_SUFFIX}`;
    try {
      await writeDump(partial);
      await chmod(partial, OWNER_ONLY_FILE);
      await rename(partial, path);
    } catch (error) {
      await rm(partial, { force: true }).catch(() => undefined);
      throw error;
    }
    const stored = await this.find(name);
    if (!stored) throw new BackupNotStoredError(path);
    return stored;
  }

  async remove(name: string): Promise<void> {
    await rm(join(this.dir, basename(name)), { force: true });
  }

  async discardUnfinished(): Promise<void> {
    const names = await this.fileNames();
    await Promise.all(
      names
        .filter((name) => name.endsWith(PARTIAL_SUFFIX))
        .map((name) => rm(join(this.dir, name), { recursive: true, force: true })),
    );
  }

  private async fileNames(): Promise<string[]> {
    try {
      return await readdir(this.dir);
    } catch (error) {
      if (isMissing(error)) return [];
      throw error;
    }
  }
}
