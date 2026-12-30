import { HttpStatus } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { AppException } from '@/common/exceptions';
import type { FixFieldType } from '@/modules/fixes/domain/constants/fix.constants';
import type { FixValueProblemType } from '@/modules/fixes/domain/errors/fix.errors';

export function toInvalidValue(field: FixFieldType, problem: FixValueProblemType): AppException {
  return new AppException(
    ErrorCode.INVALID_FIX_VALUE,
    `Value of ${field} is not accepted: ${problem}`,
    HttpStatus.BAD_REQUEST,
    { field, problem },
  );
}
