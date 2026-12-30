import { HttpStatus } from '@nestjs/common';

import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { AppException } from '@/common/exceptions';
import type * as schema from '@/database/schema';
import {
  FixConflict,
  FixConflictError,
  FixTransitionError,
  FixTransitionProblem,
  InvalidFixValueError,
  type FixConflictType,
  type FixTransitionProblemType,
} from '@/modules/fixes/domain/errors/fix.errors';

import type { FixesTransaction } from './transaction';

const CONFLICT_CODES: Readonly<Record<FixConflictType, ErrorCode>> = {
  [FixConflict.VALUE_CHANGED]: ErrorCode.VALUE_CHANGED,
  [FixConflict.TARGET_CHANGED]: ErrorCode.TARGET_CHANGED,
  [FixConflict.HISTORY_CHANGED]: ErrorCode.HISTORY_CHANGED,
  [FixConflict.ALREADY_REVERTED]: ErrorCode.ALREADY_REVERTED,
  [FixConflict.CANNOT_REVERT]: ErrorCode.CANNOT_REVERT,
};

const REASON_PROBLEMS: readonly FixTransitionProblemType[] = [
  FixTransitionProblem.REASON_REQUIRED,
  FixTransitionProblem.NOTE_REQUIRED,
];

export async function refuseInTransaction<Result>(
  db: PostgresJsDatabase<typeof schema>,
  work: (tx: FixesTransaction) => Promise<Result>,
): Promise<Result> {
  try {
    return await db.transaction(work);
  } catch (error) {
    throw toRefusal(error) ?? error;
  }
}

function toRefusal(error: unknown): AppException | null {
  if (error instanceof FixConflictError) {
    return new AppException(
      CONFLICT_CODES[error.conflict],
      error.message,
      HttpStatus.CONFLICT,
      error.problem === null ? undefined : { problem: error.problem },
    );
  }
  if (error instanceof InvalidFixValueError) {
    const { field, problem } = error;
    return new AppException(ErrorCode.INVALID_FIX_VALUE, error.message, HttpStatus.BAD_REQUEST, {
      field,
      problem,
    });
  }
  if (error instanceof FixTransitionError) {
    return REASON_PROBLEMS.includes(error.problem)
      ? new AppException(ErrorCode.REVERT_REASON_REQUIRED, error.message, HttpStatus.BAD_REQUEST, {
          problem: error.problem,
        })
      : new AppException(ErrorCode.HISTORY_CHANGED, error.message, HttpStatus.CONFLICT);
  }
  return null;
}
