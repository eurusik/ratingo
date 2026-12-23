import type { ReactionNotificationContext } from '../entities/review-reaction-notification.entity';

import { toReactionNotifications } from './reaction-recipient.policy';

const context = (
  overrides: Partial<ReactionNotificationContext> = {},
): ReactionNotificationContext => ({
  reviewId: 'review-1',
  replyId: null,
  mediaItemId: 'media-1',
  ownerId: 'owner',
  threadMuted: false,
  optedOut: false,
  ...overrides,
});

describe('toReactionNotifications', () => {
  it('writes one notification to the review author, without a reply id', () => {
    expect(toReactionNotifications(context(), 'viewer')).toEqual([
      {
        userId: 'owner',
        mediaItemId: 'media-1',
        subscriptionId: null,
        trigger: 'review_reaction',
        payload: { reviewId: 'review-1', actorId: 'viewer' },
      },
    ]);
  });

  it('points at the reply when the reaction is on a reply', () => {
    const [notification] = toReactionNotifications(context({ replyId: 'reply-1' }), 'viewer');

    expect(notification.payload).toEqual({
      reviewId: 'review-1',
      replyId: 'reply-1',
      actorId: 'viewer',
    });
  });

  it.each([
    ['your own reaction', context({ ownerId: 'viewer' })],
    ['a muted thread', context({ threadMuted: true })],
    ['reactions turned off', context({ optedOut: true })],
  ])('writes nothing for %s', (_case, blocked) => {
    expect(toReactionNotifications(blocked, 'viewer')).toEqual([]);
  });
});
