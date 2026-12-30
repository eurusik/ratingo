import type { FixFieldType, FixStateType } from '../constants/fix.constants';

export const FixValueProblem = {
  EMPTY: 'empty',
  TOO_LONG: 'too_long',
  HAS_CONTACTS: 'has_contacts',
  NOT_CLEARABLE: 'not_clearable',
  WRONG_PLACE: 'wrong_place',
  IMAGE_UNKNOWN: 'image_unknown',
  LANGUAGE_BLOCKED: 'language_blocked',
} as const;
export type FixValueProblemType = (typeof FixValueProblem)[keyof typeof FixValueProblem];

export class InvalidFixValueError extends Error {
  readonly code = 'INVALID_FIX_VALUE';

  constructor(
    readonly field: FixFieldType,
    readonly problem: FixValueProblemType,
  ) {
    super(`Value of ${field} is not accepted: ${problem}`);
    this.name = 'InvalidFixValueError';
  }
}

export const FixConflict = {
  VALUE_CHANGED: 'value_changed',
  TARGET_CHANGED: 'target_changed',
  HISTORY_CHANGED: 'history_changed',
  ALREADY_REVERTED: 'already_reverted',
  CANNOT_REVERT: 'cannot_revert',
} as const;
export type FixConflictType = (typeof FixConflict)[keyof typeof FixConflict];

export class FixConflictError extends Error {
  readonly code = 'FIX_CONFLICT';

  constructor(readonly conflict: FixConflictType) {
    super(`The change does not fit what is stored now: ${conflict}`);
    this.name = 'FixConflictError';
  }
}

export const FixTransitionProblem = {
  WRONG_STATE: 'wrong_state',
  OWN_FIX: 'own_fix',
  NOT_AUTHOR: 'not_author',
  NOT_DECIDER: 'not_decider',
  NOT_LATEST_CHANGE: 'not_latest_change',
  RECALL_EXPIRED: 'recall_expired',
  REASON_REQUIRED: 'reason_required',
  NOTE_REQUIRED: 'note_required',
} as const;
export type FixTransitionProblemType =
  (typeof FixTransitionProblem)[keyof typeof FixTransitionProblem];

export class FixTransitionError extends Error {
  readonly code = 'FIX_TRANSITION_NOT_ALLOWED';

  constructor(
    readonly event: string,
    readonly state: FixStateType,
    readonly problem: FixTransitionProblemType,
  ) {
    super(`Fix in state ${state} does not accept ${event}: ${problem}`);
    this.name = 'FixTransitionError';
  }
}
