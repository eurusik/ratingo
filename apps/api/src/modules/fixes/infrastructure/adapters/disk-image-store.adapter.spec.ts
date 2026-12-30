import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';

import { DiskImageStoreAdapter } from './disk-image-store.adapter';

const FILE = { size: 'w342', name: `p${'0a'.repeat(16)}.jpg` };

describe('DiskImageStoreAdapter', () => {
  let directory: string;
  let store: DiskImageStoreAdapter;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'image-store-'));
    store = new DiskImageStoreAdapter(join(directory, 'uploads'));
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await rm(directory, { recursive: true });
  });

  it('gives back what was put, also into a folder that did not exist', async () => {
    await store.put(FILE, Buffer.from('first'));
    await store.put(FILE, Buffer.from('second'));

    await expect(store.read(FILE)).resolves.toEqual(Buffer.from('second'));
    await expect(readdir(join(directory, 'uploads', 'media-images', 'w342'))).resolves.toEqual([
      FILE.name,
    ]);
  });

  it('gives a whole file when the same one is put twice at once', async () => {
    const content = Buffer.alloc(200_000, 7);
    await Promise.all([store.put(FILE, content), store.put(FILE, content)]);

    await expect(store.read(FILE)).resolves.toEqual(content);
  });

  it('removes a file, and a missing one is no failure', async () => {
    await store.put(FILE, Buffer.from('first'));

    await store.remove(FILE);
    await store.remove(FILE);

    await expect(store.read(FILE)).resolves.toBeNull();
  });

  it('leaves no draft behind when a file cannot be put', async () => {
    const logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const folder = join(directory, 'uploads', 'media-images', 'w342');
    await mkdir(join(folder, FILE.name), { recursive: true });

    await expect(store.put(FILE, Buffer.from('first'))).rejects.toMatchObject({
      code: ErrorCode.EXTERNAL_API_ERROR,
    });
    await expect(readdir(folder)).resolves.toEqual([FILE.name]);
    expect(logged).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'images.put_failed', store: 'disk' }),
    );
  });
});
