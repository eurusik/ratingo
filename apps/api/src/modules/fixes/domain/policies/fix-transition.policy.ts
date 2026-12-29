import {
  FixReason,
  FixReviewMode,
  FixState,
  RECALL_WINDOW_MS,
  type FixReviewModeType,
  type FixStateType,
} from '../constants/fix.constants';
import type { RevisionReason } from '../entities/override-revision.entity';
import {
  FixTransitionError,
  FixTransitionProblem,
  type FixTransitionProblemType,
} from '../errors/fix.errors';

export const FixEvent = {
  AMEND: 'amend',
  WITHDRAW: 'withdraw',
  PUBLISH: 'publish',
  REJECT: 'reject',
  MARK_ALREADY_FIXED: 'mark_already_fixed',
  CLOSE: 'close',
  RECALL: 'recall',
  REVERT: 'revert',
  GRANT_APPEAL: 'grant_appeal',
  RESTORE: 'restore',
} as const;

export interface DecidedFix {
  state: FixStateType;
  reviewMode: FixReviewModeType;
  authorId: string | null;
  decidedById: string | null;
  decidedAt: Date | null;
}

export type FixCommand =
  | { event: typeof FixEvent.AMEND | typeof FixEvent.WITHDRAW; actorId: string }
  | { event: typeof FixEvent.PUBLISH; actorId: string }
  | { event: typeof FixEvent.REJECT; reason: RevisionReason }
  | { event: typeof FixEvent.MARK_ALREADY_FIXED | typeof FixEvent.CLOSE }
  | {
      event: typeof FixEvent.RECALL;
      actorId: string;
      now: Date;
      isLatestChange: boolean;
      authorHasNewerFix: boolean;
    }
  | { event: typeof FixEvent.REVERT; actorId: string; reason: RevisionReason }
  | { event: typeof FixEvent.GRANT_APPEAL | typeof FixEvent.RESTORE };

const ACCEPTED_STATES: Readonly<Record<FixCommand['event'], readonly FixStateType[]>> = {
  [FixEvent.AMEND]: [FixState.PENDING],
  [FixEvent.WITHDRAW]: [FixState.PENDING],
  [FixEvent.PUBLISH]: [FixState.PENDING],
  [FixEvent.REJECT]: [FixState.PENDING],
  [FixEvent.MARK_ALREADY_FIXED]: [FixState.PENDING],
  [FixEvent.CLOSE]: [FixState.PENDING],
  [FixEvent.RECALL]: [FixState.PUBLISHED],
  [FixEvent.REVERT]: [FixState.PUBLISHED],
  [FixEvent.GRANT_APPEAL]: [FixState.REJECTED, FixState.REVERTED],
  [FixEvent.RESTORE]: [FixState.REVERTED],
};

export function initialFixState(reviewMode: FixReviewModeType): FixStateType {
  return reviewMode === FixReviewMode.DIRECT ? FixState.PUBLISHED : FixState.PENDING;
}

export function nextFixState(fix: DecidedFix, command: FixCommand): FixStateType {
  const problem = ACCEPTED_STATES[command.event].includes(fix.state)
    ? findProblem(fix, command)
    : FixTransitionProblem.WRONG_STATE;
  if (problem) throw new FixTransitionError(command.event, fix.state, problem);

  switch (command.event) {
    case FixEvent.AMEND:
      return FixState.PENDING;
    case FixEvent.WITHDRAW:
      return FixState.WITHDRAWN;
    case FixEvent.PUBLISH:
    case FixEvent.GRANT_APPEAL:
    case FixEvent.RESTORE:
      return FixState.PUBLISHED;
    case FixEvent.REJECT:
      return FixState.REJECTED;
    case FixEvent.MARK_ALREADY_FIXED:
      return FixState.ALREADY_FIXED;
    case FixEvent.CLOSE:
      return FixState.CLOSED;
    case FixEvent.RECALL:
      return command.authorHasNewerFix ? FixState.CLOSED : FixState.PENDING;
    case FixEvent.REVERT:
      return FixState.REVERTED;
  }
}

function findProblem(fix: DecidedFix, command: FixCommand): FixTransitionProblemType | null {
  switch (command.event) {
    case FixEvent.AMEND:
    case FixEvent.WITHDRAW:
      return command.actorId === fix.authorId ? null : FixTransitionProblem.NOT_AUTHOR;
    case FixEvent.PUBLISH:
      return command.actorId === fix.authorId ? FixTransitionProblem.OWN_FIX : null;
    case FixEvent.REJECT:
      return findReasonProblem(command.reason);
    case FixEvent.REVERT:
      return isOwnDirectFix(fix, command.actorId) ? null : findReasonProblem(command.reason);
    case FixEvent.RECALL:
      return findRecallProblem(fix, command);
    case FixEvent.MARK_ALREADY_FIXED:
    case FixEvent.CLOSE:
    case FixEvent.GRANT_APPEAL:
    case FixEvent.RESTORE:
      return null;
  }
}

function findReasonProblem({ code, note }: RevisionReason): FixTransitionProblemType | null {
  if (code === null) return FixTransitionProblem.REASON_REQUIRED;
  return code === FixReason.OTHER && !note?.trim() ? FixTransitionProblem.NOTE_REQUIRED : null;
}

function findRecallProblem(
  fix: DecidedFix,
  command: Extract<FixCommand, { event: typeof FixEvent.RECALL }>,
): FixTransitionProblemType | null {
  if (fix.reviewMode === FixReviewMode.DIRECT) return FixTransitionProblem.OWN_FIX;
  if (fix.decidedAt === null || command.actorId !== fix.decidedById) {
    return FixTransitionProblem.NOT_DECIDER;
  }
  if (!command.isLatestChange) return FixTransitionProblem.NOT_LATEST_CHANGE;
  return command.now.getTime() - fix.decidedAt.getTime() > RECALL_WINDOW_MS
    ? FixTransitionProblem.RECALL_EXPIRED
    : null;
}

export function isOwnDirectFix(
  fix: Pick<DecidedFix, 'reviewMode' | 'authorId'>,
  actorId: string,
): boolean {
  return fix.reviewMode === FixReviewMode.DIRECT && fix.authorId === actorId;
}
