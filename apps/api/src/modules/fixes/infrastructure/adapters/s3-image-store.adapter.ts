import { Logger, type OnModuleDestroy } from '@nestjs/common';

import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { ExternalApiException } from '@/common/exceptions';
import type { S3StoreSettings } from '@/config/media-uploads.config';
import type { OwnImageFile } from '@/modules/fixes/domain/entities/own-image-file.entity';
import type { IImageStorePort } from '@/modules/fixes/domain/ports/image-store.port';

import { toImageKey } from './image-key';

const MISSING_FILE_ERRORS: readonly string[] = ['NoSuchKey', 'NotFound'];

export class S3ImageStoreAdapter implements IImageStorePort, OnModuleDestroy {
  private readonly logger = new Logger(S3ImageStoreAdapter.name);
  private readonly bucket: string;
  private readonly client: S3Client;

  constructor({ bucket, region, endpoint, accessKeyId, secretAccessKey }: S3StoreSettings) {
    this.bucket = bucket;
    this.client = new S3Client({
      region,
      endpoint,
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
    });
  }

  onModuleDestroy(): void {
    this.client.destroy();
  }

  async read(file: OwnImageFile): Promise<Buffer | null> {
    const key = toImageKey(file);
    try {
      const { Body } = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      return Body ? Buffer.from(await Body.transformToByteArray()) : null;
    } catch (error) {
      const { name, message } = error as Error;
      if (MISSING_FILE_ERRORS.includes(name)) return null;
      this.logger.error({
        msg: 'images.read_failed',
        store: 's3',
        key,
        reason: `${name}: ${message}`,
      });
      throw new ExternalApiException(ErrorCode.EXTERNAL_API_ERROR, 'Image storage unavailable');
    }
  }
}
