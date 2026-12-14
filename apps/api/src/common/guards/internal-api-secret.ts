import { type ConfigService } from '@nestjs/config';

type WarnLogger = { warn(message: string): void };

export function readInternalApiSecret(
  config: ConfigService,
  logger: WarnLogger,
): string | undefined {
  const secret = config.get<string>('INTERNAL_API_SECRET');
  if (!secret && config.get<string>('NODE_ENV') === 'production') {
    logger.warn(
      'INTERNAL_API_SECRET is not set: server-side storefront requests share one per-IP rate limit',
    );
  }
  return secret;
}
