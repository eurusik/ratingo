import { mkdir, readdir, readFile, rm, stat, truncate, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { withTempDir } from '../test-support/testing';

import { UnreadableBackupError } from './backup-errors';
import { PicturePack } from './picture-pack';

const DUMP = 'PGDMP of the database';
const POSTER = 'media-images/w500/p1.jpg';
const BACKDROP = 'media-images/w1280/b1.jpg';
const PICTURE_BYTES = 40_000;
const TAR_BLOCK_BYTES = 512;

interface Install {
  pack: PicturePack;
  uploads: string;
  backups: string;
  backup: string;
}

const write = async (path: string, content: string): Promise<void> => {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
};

const installIn = async (dir: string): Promise<Install> => {
  const uploads = join(dir, 'uploads');
  const backups = join(dir, 'backups');
  const backup = join(backups, 'manual.dump');
  await write(backup, DUMP);
  return { pack: new PicturePack(uploads, {}), uploads, backups, backup };
};

const withPictures = async (dir: string): Promise<Install> => {
  const install = await installIn(dir);
  await write(join(install.uploads, POSTER), 'poster');
  await write(join(install.uploads, BACKDROP), 'b'.repeat(PICTURE_BYTES));
  await install.pack.addTo(install.backup);
  return install;
};

const dumpInside = async ({ pack, backup }: Install): Promise<string> => {
  let content = '';
  await pack.withDump(backup, async (dumpPath) => {
    content = await readFile(dumpPath, 'utf8');
  });
  return content;
};

describe('PicturePack', () => {
  it('keeps the plain dump when nothing was ever uploaded', () =>
    withTempDir(async (dir) => {
      const install = await installIn(dir);

      await install.pack.addTo(install.backup);

      expect(await readFile(install.backup, 'utf8')).toBe(DUMP);
      expect(await dumpInside(install)).toBe(DUMP);
    }));

  it('puts the pictures and the dump into one file and leaves nothing beside it', () =>
    withTempDir(async (dir) => {
      const install = await withPictures(dir);

      expect(await dumpInside(install)).toBe(DUMP);
      expect(await readdir(install.backups)).toEqual(['manual.dump']);
      expect(await readFile(join(install.uploads, POSTER), 'utf8')).toBe('poster');
    }));

  it('brings the pictures to a new install that has none', () =>
    withTempDir(async (dir) => {
      const install = await withPictures(dir);
      await rm(install.uploads, { recursive: true });

      await install.pack.bringBackFrom(install.backup);

      expect(await readFile(join(install.uploads, POSTER), 'utf8')).toBe('poster');
      expect((await stat(join(install.uploads, BACKDROP))).size).toBe(PICTURE_BYTES);
      expect(await readdir(install.backups)).toEqual(['manual.dump']);
    }));

  it('repairs a damaged picture and keeps the ones uploaded after the backup', () =>
    withTempDir(async (dir) => {
      const install = await withPictures(dir);
      const later = join(install.uploads, 'media-images/w500/p2.jpg');
      await writeFile(join(install.uploads, POSTER), 'broken');
      await writeFile(later, 'later');

      await install.pack.bringBackFrom(install.backup);

      expect(await readFile(join(install.uploads, POSTER), 'utf8')).toBe('poster');
      expect(await readFile(later, 'utf8')).toBe('later');
    }));

  it('has no pictures to bring back from a plain dump', () =>
    withTempDir(async (dir) => {
      const install = await installIn(dir);

      await install.pack.bringBackFrom(install.backup);

      expect(await readdir(dir)).toEqual(['backups']);
    }));

  it('leaves the pictures alone when the file was cut short', () =>
    withTempDir(async (dir) => {
      const install = await withPictures(dir);
      await writeFile(join(install.uploads, POSTER), 'current');
      await truncate(install.backup, PICTURE_BYTES);

      await expect(dumpInside(install)).rejects.toThrow('the file is cut short');
      await expect(install.pack.bringBackFrom(install.backup)).rejects.toThrow(
        UnreadableBackupError,
      );

      expect(await readFile(join(install.uploads, POSTER), 'utf8')).toBe('current');
      expect(await readdir(install.backups)).toEqual(['manual.dump']);
    }));

  it('says which file is broken when tar cannot read it', () =>
    withTempDir(async (dir) => {
      const install = await withPictures(dir);
      const content = await readFile(install.backup);
      content.fill('?', TAR_BLOCK_BYTES * 2, TAR_BLOCK_BYTES * 3);
      await writeFile(install.backup, content);

      await expect(install.pack.bringBackFrom(install.backup)).rejects.toThrow(
        /manual\.dump \(tar exited/,
      );
    }));

  it('cleans up after a restore that failed', () =>
    withTempDir(async (dir) => {
      const install = await withPictures(dir);
      const failing = () => Promise.reject(new Error('pg_restore exited with 1'));

      await expect(install.pack.withDump(install.backup, failing)).rejects.toThrow('pg_restore');

      expect(await readdir(install.backups)).toEqual(['manual.dump']);
    }));
});
