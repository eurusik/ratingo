import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { ExternalApiException } from '@/common/exceptions';
import type { OwnImageFile } from '@/modules/fixes/domain/entities/own-image-file.entity';
import type { IImageStorePort } from '@/modules/fixes/domain/ports/image-store.port';

import { toImageKey } from './image-key';

export class DiskImageStoreAdapter implements IImageStorePort {
  private readonly logger = new Logger(DiskImageStoreAdapter.name);

  constructor(private readonly directory: string) {}

  async read(file: OwnImageFile): Promise<Buffer | null> {
    const key = toImageKey(file);
    try {
      return await readFile(join(this.directory, key));
    } catch (error) {
      const { code, message } = error as NodeJS.ErrnoException;
      if (code === 'ENOENT') return null;
      this.logger.error({ msg: 'images.read_failed', store: 'disk', key, reason: message });
      throw new ExternalApiException(ErrorCode.EXTERNAL_API_ERROR, 'Image storage unavailable');
    }
  }
}
