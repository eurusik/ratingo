import * as fc from 'fast-check';

import type { ReplyNotificationContext } from '../entities/review-reply-notification.entity';

import {
  backfillReadAt,
  backfillStartMs,
  replyRecipients,
  toReplyNotifications,
} from './reply-recipients.policy';

const DAY_MS = 86_400_000;
const NOW_MS = 1_797_854_400_000;
const at = (offsetMs: number): Date => ({ getTime: (): number => NOW_MS + offsetMs }) as Date;

function context(overrides: Partial<ReplyNotificationContext> = {}): ReplyNotificationContext {
  return {
    replyId: 'reply-1',
    reviewId: 'review-1',
    mediaItemId: 'media-1',
    actorId: 'actor',
    repliedAt: at(-DAY_MS),
    reviewAuthorId: 'review-author',
    answeredAuthorId: null,
    mutedUserIds: [],
    optedOutUserIds: [],
    ...overrides,
  };
}

describe('replyRecipients', () => {
  it('notifies the review author about a reply to the review', () => {
    expect(replyRecipients(context())).toEqual(['review-author']);
  });

  it('notifies the review author and the person answered in a branch', () => {
    expect(replyRecipients(context({ answeredAuthorId: 'oleh' }))).toEqual([
      'review-author',
      'oleh',
    ]);
  });

  it('sends one notification when both rules point at the same person', () => {
    expect(replyRecipients(context({ answeredAuthorId: 'review-author' }))).toEqual([
      'review-author',
    ]);
  });

  it('never notifies the person who wrote the reply', () => {
    expect(replyRecipients(context({ actorId: 'review-author' }))).toEqual([]);
    expect(replyRecipients(context({ actorId: 'oleh', answeredAuthorId: 'oleh' }))).toEqual([
      'review-author',
    ]);
  });

  it('skips people who muted the thread', () => {
    expect(
      replyRecipients(context({ answeredAuthorId: 'oleh', mutedUserIds: ['review-author'] })),
    ).toEqual(['oleh']);
  });

  it('skips people who turned discussions off', () => {
    expect(
      replyRecipients(context({ answeredAuthorId: 'oleh', optedOutUserIds: ['oleh'] })),
    ).toEqual(['review-author']);
  });

  it('never includes the actor, a muted or an opted-out user, and never repeats anyone', () => {
    const id = fc.constantFrom('a', 'b', 'c', 'd');
    fc.assert(
      fc.property(
        id,
        id,
        fc.option(id, { nil: null }),
        fc.array(id),
        fc.array(id),
        (actorId, reviewAuthorId, answeredAuthorId, mutedUserIds, optedOutUserIds) => {
          const recipients = replyRecipients(
            context({ actorId, reviewAuthorId, answeredAuthorId, mutedUserIds, optedOutUserIds }),
          );
          expect(new Set(recipients).size).toBe(recipients.length);
          for (const recipient of recipients) {
            expect(recipient).not.toBe(actorId);
            expect(mutedUserIds).not.toContain(recipient);
            expect(optedOutUserIds).not.toContain(recipient);
            expect([reviewAuthorId, answeredAuthorId]).toContain(recipient);
          }
        },
      ),
    );
  });
});

describe('toReplyNotifications', () => {
  it('stores only ids, at the reply time', () => {
    const repliedAt = at(-2 * DAY_MS);

    expect(toReplyNotifications(context({ repliedAt }), null)).toEqual([
      {
        userId: 'review-author',
        mediaItemId: 'media-1',
        subscriptionId: null,
        trigger: 'review_reply',
        payload: { reviewId: 'review-1', replyId: 'reply-1' },
        createdAt: repliedAt,
        readAt: null,
      },
    ]);
  });
});

describe('backfill dates', () => {
  const now = at(0);

  it('keeps replies from the last 7 days unread', () => {
    expect(backfillReadAt(at(-7 * DAY_MS), now, 7)).toBeNull();
  });

  it('marks older replies as read at backfill time', () => {
    expect(backfillReadAt(at(-7 * DAY_MS - 1000), now, 7)).toBe(now);
  });

  it('starts the backfill 30 days back', () => {
    expect(backfillStartMs(now, 30)).toBe(NOW_MS - 30 * DAY_MS);
  });
});
