import { HttpStatus } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { AppException } from '@/common/exceptions/app.exception';
import type { ReactorsCursor } from '@/modules/reviews/domain/entities/review-reaction.entity';

const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function encodeReactorsCursor(cursor: ReactorsCursor): string {
  return Buffer.from(`${cursor.reactedAt.toISOString()}|${cursor.userId}`).toString('base64url');
}

export function decodeReactorsCursor(value: string): ReactorsCursor {
  const [iso, userId, ...rest] = Buffer.from(value, 'base64url').toString('utf8').split('|');
  const reactedAt = new Date(iso);
  if (
    rest.length > 0 ||
    !ISO_TIMESTAMP.test(iso) ||
    !userId ||
    !UUID.test(userId) ||
    Number.isNaN(reactedAt.getTime()) ||
    reactedAt.toISOString() !== iso
  ) {
    throw new AppException(ErrorCode.INVALID_INPUT, 'Invalid cursor', HttpStatus.BAD_REQUEST);
  }
  return { reactedAt, userId };
}
