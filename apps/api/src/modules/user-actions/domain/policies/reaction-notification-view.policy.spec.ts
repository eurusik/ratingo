import * as fc from 'fast-check';

import { REACTION_TYPE_VALUES, type ReactionType } from '@/modules/shared/contracts';

import {
  NOTIFICATION_REACTIONS_LIMIT,
  toReactionNotificationView,
  topReactions,
  type ReactionNotificationGroup,
  type ReactionNotificationSource,
} from './reaction-notification-view.policy';

const group = (overrides: Partial<ReactionNotificationGroup> = {}): ReactionNotificationGroup => ({
  reviewId: 'review-1',
  replyId: null,
  actorIds: ['sofiia', 'oleh'],
  threadMuted: false,
  ...overrides,
});

const source = (
  overrides: Partial<ReactionNotificationSource> = {},
): ReactionNotificationSource => ({
  actor: { id: 'sofiia', username: 'sofiia', avatarUrl: 's.jpg', isProfilePublic: true },
  reactions: ['fire', 'heart', 'fire'],
  replyContent: null,
  ...overrides,
});

describe('topReactions', () => {
  it('puts the most popular first and breaks ties in the picker order', () => {
    expect(topReactions(['think', 'fire', 'laugh', 'fire', 'sad'])).toEqual([
      'fire',
      'laugh',
      'sad',
    ]);
  });

  it('returns at most three distinct reactions, none less popular than a skipped one', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...REACTION_TYPE_VALUES)), (reactions) => {
        const top = topReactions(reactions);
        const countOf = (type: ReactionType): number =>
          reactions.filter((item) => item === type).length;
        const skipped = REACTION_TYPE_VALUES.filter((type) => !top.includes(type));

        expect(top).toHaveLength(Math.min(NOTIFICATION_REACTIONS_LIMIT, new Set(reactions).size));
        expect(new Set(top).size).toBe(top.length);
        for (const shown of top) {
          for (const hidden of skipped) {
            expect(countOf(shown)).toBeGreaterThanOrEqual(countOf(hidden));
          }
        }
      }),
    );
  });
});

describe('toReactionNotificationView', () => {
  it('names the newest person and counts the others', () => {
    expect(toReactionNotificationView(group(), source())).toEqual({
      reviewId: 'review-1',
      replyId: null,
      actor: { username: 'sofiia', avatarUrl: 's.jpg', anonymous: false },
      othersCount: 1,
      reactions: ['fire', 'heart'],
      excerpt: null,
      threadMuted: false,
    });
  });

  it('gives away nothing about a private profile', () => {
    const actor = {
      id: 'secret-id',
      username: 'secret',
      avatarUrl: 'x.jpg',
      isProfilePublic: false,
    };
    const view = toReactionNotificationView(group({ actorIds: ['secret-id'] }), source({ actor }));

    expect(view.actor).toEqual({ username: null, avatarUrl: null, anonymous: true });
    expect(JSON.stringify(view)).not.toContain('secret');
  });

  it('shows the start of your own reply', () => {
    const view = toReactionNotificationView(
      group({ replyId: 'reply-1' }),
      source({ replyContent: 'So\n  true' }),
    );

    expect(view).toMatchObject({ replyId: 'reply-1', excerpt: 'So true' });
  });
});
