import type { Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { ExternalApiException } from '@/common/exceptions';

export function reportStoreFailure(
  logger: Logger,
  { action, ...details }: { action: string; store: string; key: string; reason: string },
): ExternalApiException {
  logger.error({ message: `images.${action}_failed`, ...details });
  return new ExternalApiException(ErrorCode.EXTERNAL_API_ERROR, 'Image storage unavailable');
}
