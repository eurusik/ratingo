import type { FixFieldType, FixStateType } from '../constants/fix.constants';

export const FixValueProblem = {
  EMPTY: 'empty',
  TOO_LONG: 'too_long',
  HAS_CONTACTS: 'has_contacts',
  NOT_CLEARABLE: 'not_clearable',
  WRONG_PLACE: 'wrong_place',
  BAD_DATE: 'bad_date',
  DATE_OUT_OF_RANGE: 'date_out_of_range',
  YEAR_NOT_PAST: 'year_not_past',
  BAD_NUMBER: 'bad_number',
  BAD_CHOICE: 'bad_choice',
  IMAGE_UNKNOWN: 'image_unknown',
  IMAGE_NOT_READY: 'image_not_ready',
  NOT_IMAGE: 'not_image',
  UNSUPPORTED_FORMAT: 'unsupported_format',
  FILE_TOO_LARGE: 'file_too_large',
  TOO_SMALL: 'too_small',
  WRONG_SHAPE: 'wrong_shape',
  LANGUAGE_BLOCKED: 'language_blocked',
  LANGUAGE_REQUIRED: 'language_required',
  NOT_YOUTUBE_LINK: 'not_youtube_link',
  NO_VIDEO_IN_LINK: 'no_video_in_link',
  VIDEO_UNAVAILABLE: 'video_unavailable',
  TRAILER_EXISTS: 'trailer_exists',
  TRAILER_HIDDEN: 'trailer_hidden',
  TRAILER_LIMIT: 'trailer_limit',
  TRAILER_UNKNOWN: 'trailer_unknown',
  STILL_UNKNOWN: 'still_unknown',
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

  constructor(
    readonly conflict: FixConflictType,
    readonly problem: FixValueProblemType | null = null,
  ) {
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
