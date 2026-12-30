import { type ChildProcess } from 'node:child_process';
import { mkdir, open, readdir, rename, rm, symlink } from 'node:fs/promises';
import { basename, dirname, join, relative } from 'node:path';

import { type BackupPictures } from '../application/ports';

import { UnreadableBackupError } from './backup-errors';
import { CommandFailedError, runToCompletion } from './command';
import { giveTo, isMissing, OWNER_ONLY_DIR, pathExists } from './files';
import { type ServiceAccount } from './service-account';

const DUMP_MEMBER = 'database.dump';
const PICTURES_MEMBER = 'uploads';
const PACK_SIGNATURE = Buffer.from(`${DUMP_MEMBER}\0`);
const PACK_ENDING = Buffer.alloc(1_024);
const WORK_SUFFIX = '.work.partial';

const readPart = async (
  path: string,
  length: number,
  startIn: (size: number) => number,
): Promise<Buffer> => {
  const file = await open(path);
  try {
    const part = Buffer.alloc(length);
    const { size } = await file.stat();
    const { bytesRead } = await file.read(part, 0, length, Math.max(0, startIn(size)));
    return part.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
};

const isPack = async (path: string): Promise<boolean> =>
  (await readPart(path, PACK_SIGNATURE.length, () => 0)).equals(PACK_SIGNATURE);

const isWhole = async (path: string): Promise<boolean> =>
  (await readPart(path, PACK_ENDING.length, (size) => size - PACK_ENDING.length)).equals(
    PACK_ENDING,
  );

const filesUnder = async (dir: string): Promise<string[]> => {
  try {
    const entries = await readdir(dir, { recursive: true, withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile())
      .map((entry) => relative(dir, join(entry.parentPath, entry.name)));
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
};

export class PicturePack implements BackupPictures {
  constructor(
    private readonly uploadsDir: string,
    private readonly account: ServiceAccount,
    private readonly onSpawn: (child: ChildProcess) => void = () => undefined,
  ) {}

  async addTo(dumpPath: string): Promise<void> {
    if (!(await pathExists(this.uploadsDir))) return;
    await this.inWorkDir(dumpPath, async (workDir) => {
      await rename(dumpPath, join(workDir, DUMP_MEMBER));
      await symlink(this.uploadsDir, join(workDir, PICTURES_MEMBER));
      await this.tar(['-chf', dumpPath, '-C', workDir, DUMP_MEMBER, PICTURES_MEMBER]);
    });
  }

  async withDump(backupPath: string, use: (dumpPath: string) => Promise<void>): Promise<void> {
    if (!(await isPack(backupPath))) return use(backupPath);
    await this.inWorkDir(backupPath, async (workDir) => {
      await this.unpack(backupPath, workDir, DUMP_MEMBER);
      await use(join(workDir, DUMP_MEMBER));
    });
  }

  async bringBackFrom(backupPath: string): Promise<void> {
    if (!(await isPack(backupPath))) return;
    await this.inWorkDir(backupPath, async (workDir) => {
      await this.unpack(backupPath, workDir, PICTURES_MEMBER);
      await this.moveIntoPlace(join(workDir, PICTURES_MEMBER));
    });
  }

  private async moveIntoPlace(unpackedDir: string): Promise<void> {
    for (const file of await filesUnder(unpackedDir)) {
      const target = join(this.uploadsDir, file);
      await this.ownFolder(dirname(target));
      await rename(join(unpackedDir, file), target);
    }
  }

  private async ownFolder(dir: string): Promise<void> {
    const firstCreated = await mkdir(dir, { recursive: true, mode: OWNER_ONLY_DIR });
    if (firstCreated === undefined) return;
    for (let created = dir; created.startsWith(firstCreated); created = dirname(created)) {
      await giveTo(this.account, created);
    }
  }

  private async unpack(backupPath: string, workDir: string, member: string): Promise<void> {
    if (!(await isWhole(backupPath))) {
      throw new UnreadableBackupError(basename(backupPath), 'the file is cut short');
    }
    await giveTo(this.account, backupPath);
    try {
      await this.tar(['-xf', backupPath, '-C', workDir, member]);
    } catch (error) {
      if (error instanceof CommandFailedError) {
        throw new UnreadableBackupError(basename(backupPath), error.message);
      }
      throw error;
    }
  }

  private async inWorkDir(
    backupPath: string,
    work: (workDir: string) => Promise<void>,
  ): Promise<void> {
    const workDir = `${backupPath}${WORK_SUFFIX}`;
    await rm(workDir, { recursive: true, force: true });
    await mkdir(workDir, { mode: OWNER_ONLY_DIR });
    try {
      await giveTo(this.account, workDir);
      await work(workDir);
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  }

  private tar(args: string[]): Promise<void> {
    return runToCompletion({ name: 'tar', command: 'tar', args, ...this.account }, this.onSpawn);
  }
}
