import { mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { IMPORTED } from '../domain/backup';
import { withTempDir } from '../test-support/testing';

import { BackupDir } from './backup-dir';

const OWNER_ONLY = 0o600;
const PERMISSION_BITS = 0o777;
const NAME = 'ratingo-manual-20261201-030405.dump';
const writeText =
  (text: string) =>
  (path: string): Promise<void> =>
    writeFile(path, text);

describe('BackupDir', () => {
  it('has no backups before the first one, even without its folder', () =>
    withTempDir(async (dir) => {
      const backups = new BackupDir(join(dir, 'backups'), {});

      expect(await backups.list()).toEqual([]);
      expect(await backups.find(NAME)).toBeNull();
    }));

  it('stores a backup readable only by the owner and leaves no partial file', () =>
    withTempDir(async (dir) => {
      const backups = new BackupDir(join(dir, 'backups'), {});

      const stored = await backups.store(NAME, writeText('dump'));

      expect(stored).toMatchObject({
        name: NAME,
        reason: 'manual',
        takenAt: new Date('2026-12-01T03:04:05Z'),
        path: join(dir, 'backups', NAME),
        bytes: 4,
      });
      expect(await readdir(join(dir, 'backups'))).toEqual([NAME]);
      expect((await stat(stored.path)).mode & PERMISSION_BITS).toBe(OWNER_ONLY);
    }));

  it('leaves nothing behind when the dump fails', () =>
    withTempDir(async (dir) => {
      const backups = new BackupDir(dir, {});
      const failing = async (path: string): Promise<void> => {
        await writeFile(path, 'half');
        throw new Error('pg_dump exited with 1');
      };

      await expect(backups.store(NAME, failing)).rejects.toThrow('pg_dump exited with 1');
      expect(await readdir(dir)).toEqual([]);
    }));

  it('lists a copied-in file as imported, dated by the file, and skips everything else', () =>
    withTempDir(async (dir) => {
      const backups = new BackupDir(dir, {});
      await backups.store(NAME, writeText('dump'));
      await writeFile(join(dir, 'from-old-server.dump'), 'older');
      await writeFile(join(dir, 'notes.txt'), 'not a backup');
      await writeFile(join(dir, `${NAME}.partial`), 'unfinished');

      const listed = await backups.list();

      expect(listed.map((backup) => [backup.name, backup.reason]).sort()).toEqual([
        ['from-old-server.dump', IMPORTED],
        [NAME, 'manual'],
      ]);
    }));

  it('looks only inside its own folder, whatever path it is given', () =>
    withTempDir(async (dir) => {
      await writeFile(join(dir, 'outside.dump'), 'secret');
      const backups = new BackupDir(join(dir, 'backups'), {});
      await backups.store(NAME, writeText('dump'));

      expect(await backups.find('../outside.dump')).toBeNull();
      expect((await backups.find(`/somewhere/else/${NAME}`))?.path).toBe(
        join(dir, 'backups', NAME),
      );

      await backups.remove('../outside.dump');
      expect(await readdir(dir)).toContain('outside.dump');
    }));

  it('clears dumps a crash left unfinished and keeps the finished ones', () =>
    withTempDir(async (dir) => {
      const backups = new BackupDir(dir, {});
      await backups.store(NAME, writeText('dump'));
      await writeFile(join(dir, 'ratingo-nightly-20261130-030000.dump.partial'), 'half');
      await mkdir(join(dir, `${NAME}.partial.work.partial`));
      await writeFile(join(dir, `${NAME}.partial.work.partial`, 'database.dump'), 'half');

      await backups.discardUnfinished();
      await new BackupDir(join(dir, 'missing'), {}).discardUnfinished();

      expect(await readdir(dir)).toEqual([NAME]);
    }));

  it('removes a backup and does not mind one that is already gone', () =>
    withTempDir(async (dir) => {
      const backups = new BackupDir(dir, {});
      await backups.store(NAME, writeText('dump'));

      await backups.remove(NAME);
      await backups.remove(NAME);

      expect(await backups.list()).toEqual([]);
    }));
});
