import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { Logger } from '@nestjs/common';

import type { OwnImageFile } from '@/modules/fixes/domain/entities/own-image-file.entity';
import type { IImageStorePort } from '@/modules/fixes/domain/ports/image-store.port';

import { toImageKey } from './image-key';
import { reportStoreFailure } from './image-store-failure';

export class DiskImageStoreAdapter implements IImageStorePort {
  readonly isEnabled = true;
  private readonly logger = new Logger(DiskImageStoreAdapter.name);

  constructor(private readonly directory: string) {}

  read(file: OwnImageFile): Promise<Buffer | null> {
    return this.attempt('read', file, async (path) => {
      try {
        return await readFile(path);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
      }
    });
  }

  put(file: OwnImageFile, content: Buffer): Promise<void> {
    return this.attempt('put', file, async (path) => {
      const draft = `${path}.${randomUUID()}.tmp`;
      await mkdir(dirname(path), { recursive: true });
      try {
        await writeFile(draft, content);
        await rename(draft, path);
      } catch (error) {
        await rm(draft, { force: true });
        throw error;
      }
    });
  }

  remove(file: OwnImageFile): Promise<void> {
    return this.attempt('remove', file, (path) => rm(path, { force: true }));
  }

  private async attempt<Result>(
    action: string,
    file: OwnImageFile,
    work: (path: string) => Promise<Result>,
  ): Promise<Result> {
    const key = toImageKey(file);
    try {
      return await work(join(this.directory, key));
    } catch (error) {
      throw reportStoreFailure(this.logger, {
        action,
        store: 'disk',
        key,
        reason: (error as Error).message,
      });
    }
  }
}
