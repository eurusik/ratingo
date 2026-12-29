import { utcDateFromDayId } from '@/common/utils/date.util';

import {
  FixReason,
  FixReviewMode,
  FixState,
  RECALL_WINDOW_MS,
  type FixStateType,
} from '../constants/fix.constants';
import { FixTransitionError, FixTransitionProblem } from '../errors/fix.errors';

import {
  FixEvent,
  initialFixState,
  nextFixState,
  type DecidedFix,
  type FixCommand,
} from './fix-transition.policy';

const AUTHOR = 'author';
const MODERATOR = 'moderator';

function msAfterDecision(milliseconds: number): Date {
  const moment = utcDateFromDayId('20260110');
  moment.setUTCMilliseconds(milliseconds);
  return moment;
}

const reason = { code: FixReason.INACCURATE, note: null };

const pending: DecidedFix = {
  state: FixState.PENDING,
  reviewMode: FixReviewMode.PRE,
  authorId: AUTHOR,
  decidedById: null,
  decidedAt: null,
};
const published: DecidedFix = {
  ...pending,
  state: FixState.PUBLISHED,
  decidedById: MODERATOR,
  decidedAt: msAfterDecision(0),
};
const direct: DecidedFix = {
  ...published,
  reviewMode: FixReviewMode.DIRECT,
  authorId: MODERATOR,
};
const recall = {
  event: FixEvent.RECALL,
  actorId: MODERATOR,
  now: msAfterDecision(RECALL_WINDOW_MS),
  isLatestChange: true,
  authorHasNewerFix: false,
} as const;

function problemOf(fix: DecidedFix, command: FixCommand): string {
  try {
    return `allowed: ${nextFixState(fix, command)}`;
  } catch (error) {
    if (error instanceof FixTransitionError) return error.problem;
    throw error;
  }
}

describe('initialFixState', () => {
  it('waits for review unless a moderator edits directly', () => {
    expect(initialFixState(FixReviewMode.PRE)).toBe(FixState.PENDING);
    expect(initialFixState(FixReviewMode.DIRECT)).toBe(FixState.PUBLISHED);
  });
});

describe('nextFixState', () => {
  const allowed: [DecidedFix, FixCommand, FixStateType][] = [
    [pending, { event: FixEvent.AMEND, actorId: AUTHOR }, FixState.PENDING],
    [pending, { event: FixEvent.WITHDRAW, actorId: AUTHOR }, FixState.WITHDRAWN],
    [pending, { event: FixEvent.PUBLISH, actorId: MODERATOR }, FixState.PUBLISHED],
    [pending, { event: FixEvent.REJECT, reason }, FixState.REJECTED],
    [pending, { event: FixEvent.MARK_ALREADY_FIXED }, FixState.ALREADY_FIXED],
    [pending, { event: FixEvent.CLOSE }, FixState.CLOSED],
    [published, recall, FixState.PENDING],
    [published, { ...recall, authorHasNewerFix: true }, FixState.CLOSED],
    [published, { event: FixEvent.REVERT, actorId: MODERATOR, reason }, FixState.REVERTED],
    [
      { ...published, state: FixState.REJECTED },
      { event: FixEvent.GRANT_APPEAL },
      FixState.PUBLISHED,
    ],
    [
      { ...published, state: FixState.REVERTED },
      { event: FixEvent.GRANT_APPEAL },
      FixState.PUBLISHED,
    ],
    [{ ...published, state: FixState.REVERTED }, { event: FixEvent.RESTORE }, FixState.PUBLISHED],
  ];

  it.each(allowed)('moves %j by %j to %s', (fix, command, state) => {
    expect(nextFixState(fix, command)).toBe(state);
  });

  it('refuses every event in every other state', () => {
    const commands = new Map(allowed.map(([, command]) => [command.event, command]));
    for (const command of commands.values()) {
      const accepted = allowed
        .filter(([, { event }]) => event === command.event)
        .map(([fix]) => fix.state);
      const others = Object.values(FixState).filter((state) => !accepted.includes(state));
      for (const state of others) {
        expect(problemOf({ ...published, state }, command)).toBe(FixTransitionProblem.WRONG_STATE);
      }
    }
  });

  it('lets only the author change or withdraw a fix', () => {
    for (const event of [FixEvent.AMEND, FixEvent.WITHDRAW]) {
      expect(problemOf(pending, { event, actorId: MODERATOR })).toBe(
        FixTransitionProblem.NOT_AUTHOR,
      );
    }
  });

  it('does not let moderators approve their own fix', () => {
    expect(problemOf(pending, { event: FixEvent.PUBLISH, actorId: AUTHOR })).toBe(
      FixTransitionProblem.OWN_FIX,
    );
  });

  it('asks for a reason, and for words when the reason is «other»', () => {
    const withoutReason = { code: null, note: 'Просто так' };
    const other = { code: FixReason.OTHER, note: '  ' };

    expect(problemOf(pending, { event: FixEvent.REJECT, reason: withoutReason })).toBe(
      FixTransitionProblem.REASON_REQUIRED,
    );
    expect(
      problemOf(published, { event: FixEvent.REVERT, actorId: MODERATOR, reason: other }),
    ).toBe(FixTransitionProblem.NOTE_REQUIRED);
    expect(
      problemOf(pending, { event: FixEvent.REJECT, reason: { ...other, note: 'Дубль' } }),
    ).toBe(`allowed: ${FixState.REJECTED}`);
  });

  it('lets moderators undo their own direct edit without a reason, but not someone else’s', () => {
    const noReason = { code: null, note: null };

    expect(
      nextFixState(direct, { event: FixEvent.REVERT, actorId: MODERATOR, reason: noReason }),
    ).toBe(FixState.REVERTED);
    expect(problemOf(direct, { event: FixEvent.REVERT, actorId: 'other', reason: noReason })).toBe(
      FixTransitionProblem.REASON_REQUIRED,
    );
  });

  it.each([
    [
      'another moderator',
      published,
      { ...recall, actorId: 'other' },
      FixTransitionProblem.NOT_DECIDER,
    ],
    [
      'a newer change',
      published,
      { ...recall, isLatestChange: false },
      FixTransitionProblem.NOT_LATEST_CHANGE,
    ],
    [
      'a late click',
      published,
      { ...recall, now: msAfterDecision(RECALL_WINDOW_MS + 1) },
      FixTransitionProblem.RECALL_EXPIRED,
    ],
    ['a direct edit', direct, recall, FixTransitionProblem.OWN_FIX],
  ])('refuses to recall after %s', (_, fix, command, problem) => {
    expect(problemOf(fix, command)).toBe(problem);
  });
});
