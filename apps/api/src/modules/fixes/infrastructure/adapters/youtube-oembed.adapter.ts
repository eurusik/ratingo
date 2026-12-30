import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { ExternalApiException } from '@/common/exceptions/external-api.exception';
import {
  HttpError,
  ResilientHttpClient,
  type RetryConfig,
} from '@/common/http/resilient-http.client';
import youtubeConfig, { YOUTUBE_DEFAULT_URL } from '@/config/youtube.config';
import type { FoundVideo, IVideoLookupPort } from '@/modules/fixes/domain/ports/video-lookup.port';

const RETRY_CONFIG: Partial<RetryConfig> = {
  maxRetries: 1,
  baseDelayMs: 300,
  maxTotalTimeMs: 9_000,
  timeoutMs: 4_000,
};
const UNAVAILABLE_STATUSES: readonly (number | undefined)[] = [
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
];

@Injectable()
export class YoutubeOembedAdapter implements IVideoLookupPort {
  private readonly logger = new Logger(YoutubeOembedAdapter.name);
  private readonly httpClient = new ResilientHttpClient(RETRY_CONFIG);

  constructor(
    @Inject(youtubeConfig.KEY)
    private readonly config: ConfigType<typeof youtubeConfig>,
  ) {}

  async findVideo(key: string): Promise<FoundVideo | null> {
    const result = await this.httpClient.fetch<{ title?: unknown } | null>(this.toAddress(key), {
      redirect: 'manual',
      headers: { Accept: 'application/json' },
    });
    if (result.success) {
      const title = result.data?.title;
      return { name: typeof title === 'string' ? title : '' };
    }
    const statusCode = result.error instanceof HttpError ? result.error.status : undefined;
    if (UNAVAILABLE_STATUSES.includes(statusCode)) return null;
    const reason = result.error?.message ?? 'request failed';
    this.logger.warn({ message: 'fixes.video_lookup_failed', videoKey: key, statusCode, reason });
    throw new ExternalApiException(ErrorCode.EXTERNAL_API_ERROR, `YouTube: ${reason}`, {
      statusCode,
    });
  }

  private toAddress(key: string): string {
    const query = new URLSearchParams({
      url: `${YOUTUBE_DEFAULT_URL}/watch?v=${key}`,
      format: 'json',
    });
    return `${this.config.url}/oembed?${query.toString()}`;
  }
}
