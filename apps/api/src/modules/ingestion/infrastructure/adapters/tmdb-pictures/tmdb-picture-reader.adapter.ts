import { HttpStatus, Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { ExternalApiException } from '@/common/exceptions/external-api.exception';
import {
  HttpError,
  ResilientHttpClient,
  type RetryConfig,
} from '@/common/http/resilient-http.client';
import { errorMessage } from '@/common/utils/error.utils';
import { loadSharp, type SharpLibrary } from '@/common/utils/load-sharp';
import tmdbConfig from '@/config/tmdb.config';
import { type GrayPicture } from '@/modules/ingestion/domain/picture-match';
import {
  type IPictureReaderPort,
  PICTURE_SHAPE,
  type PictureShape,
  type PictureToRead,
} from '@/modules/ingestion/domain/ports/picture-reader.port';

const RETRY_CONFIG: Partial<RetryConfig> = {
  maxRetries: 2,
  baseDelayMs: 300,
  maxTotalTimeMs: 15_000,
  timeoutMs: 8000,
};
const RENDITIONS: Record<PictureShape, { folder: string; width: number; height: number }> = {
  [PICTURE_SHAPE.BACKDROP]: { folder: 'w300', width: 160, height: 90 },
  [PICTURE_SHAPE.POSTER]: { folder: 'w185', width: 120, height: 180 },
};
const MAX_INPUT_PIXELS = 1_000_000;

@Injectable()
export class TmdbPictureReaderAdapter implements IPictureReaderPort, OnModuleInit {
  private readonly logger = new Logger(TmdbPictureReaderAdapter.name);
  private readonly httpClient = new ResilientHttpClient(RETRY_CONFIG);
  private sharp: SharpLibrary | null = null;

  constructor(
    @Inject(tmdbConfig.KEY)
    private readonly config: ConfigType<typeof tmdbConfig>,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      this.sharp = await loadSharp();
    } catch (error) {
      this.logger.error({
        message: 'ingestion.picture_reader.unavailable',
        reason: errorMessage(error),
      });
    }
  }

  isAvailable(): boolean {
    return this.sharp !== null;
  }

  async read({ path, shape }: PictureToRead): Promise<GrayPicture | null> {
    const { folder, width, height } = RENDITIONS[shape];
    const { data, error } = await this.request(`${this.config.imageUrl}/${folder}${path}`);
    if (data) return this.toGray(data, { path, width, height });
    if (error instanceof HttpError && error.status === HttpStatus.NOT_FOUND) return null;
    throw new ExternalApiException(ErrorCode.TMDB_API_ERROR, 'TMDB picture did not load', {
      path,
      reason: errorMessage(error),
    });
  }

  private async request(url: string): Promise<{ data: Buffer | null; error?: Error }> {
    const result = await this.httpClient.fetchBytes(url);
    return result.success ? { data: result.data } : { data: null, error: result.error };
  }

  private async toGray(
    file: Buffer,
    { path, width, height }: { path: string; width: number; height: number },
  ): Promise<GrayPicture | null> {
    if (!this.sharp) return null;
    try {
      const pixels = await this.sharp(file, { limitInputPixels: MAX_INPUT_PIXELS })
        .flatten({ background: '#000000' })
        .resize(width, height, { fit: 'fill' })
        .greyscale()
        .raw({ depth: 'uchar' })
        .toBuffer();
      return { width, height, luma: Float32Array.from(pixels) };
    } catch (error) {
      this.logger.warn({
        message: 'ingestion.picture_reader.unreadable',
        path,
        reason: errorMessage(error),
      });
      return null;
    }
  }
}
