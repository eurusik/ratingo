import { Logger, type OnModuleDestroy } from '@nestjs/common';

import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

import type { S3StoreSettings } from '@/config/media-uploads.config';
import type { OwnImageFile } from '@/modules/fixes/domain/entities/own-image-file.entity';
import type { IImageStorePort } from '@/modules/fixes/domain/ports/image-store.port';

import { toImageKey } from './image-key';
import { reportStoreFailure } from './image-store-failure';

const MISSING_FILE_ERRORS: readonly string[] = ['NoSuchKey', 'NotFound'];
const CONNECTION_TIMEOUT_MS = 3_000;
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_ATTEMPTS = 2;
const FILE_CACHE = 'public, max-age=31536000, immutable';

export class S3ImageStoreAdapter implements IImageStorePort, OnModuleDestroy {
  readonly isEnabled = true;
  private readonly logger = new Logger(S3ImageStoreAdapter.name);
  private readonly bucket: string;
  private readonly client: S3Client;

  constructor(
    { bucket, region, endpoint, accessKeyId, secretAccessKey }: S3StoreSettings,
    requestTimeoutMs = REQUEST_TIMEOUT_MS,
  ) {
    this.bucket = bucket;
    this.client = new S3Client({
      region,
      endpoint,
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
      maxAttempts: MAX_ATTEMPTS,
      requestHandler: {
        connectionTimeout: CONNECTION_TIMEOUT_MS,
        requestTimeout: requestTimeoutMs,
        throwOnRequestTimeout: true,
      },
    });
  }

  onModuleDestroy(): void {
    this.client.destroy();
  }

  read(file: OwnImageFile): Promise<Buffer | null> {
    return this.attempt('read', file, async (target) => {
      try {
        const { Body } = await this.client.send(new GetObjectCommand(target));
        return Body ? Buffer.from(await Body.transformToByteArray()) : null;
      } catch (error) {
        if (MISSING_FILE_ERRORS.includes((error as Error).name)) return null;
        throw error;
      }
    });
  }

  put(file: OwnImageFile, content: Buffer): Promise<void> {
    return this.attempt('put', file, async (target) => {
      await this.client.send(
        new PutObjectCommand({
          ...target,
          Body: content,
          ContentType: 'image/jpeg',
          CacheControl: FILE_CACHE,
        }),
      );
    });
  }

  remove(file: OwnImageFile): Promise<void> {
    return this.attempt('remove', file, async (target) => {
      await this.client.send(new DeleteObjectCommand(target));
    });
  }

  private async attempt<Result>(
    action: string,
    file: OwnImageFile,
    work: (target: { Bucket: string; Key: string }) => Promise<Result>,
  ): Promise<Result> {
    const key = toImageKey(file);
    try {
      return await work({ Bucket: this.bucket, Key: key });
    } catch (error) {
      const { name, message } = error as Error;
      throw reportStoreFailure(this.logger, {
        action,
        store: 's3',
        key,
        reason: `${name}: ${message}`,
      });
    }
  }
}
