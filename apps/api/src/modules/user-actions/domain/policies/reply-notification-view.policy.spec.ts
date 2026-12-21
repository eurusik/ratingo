import * as fc from 'fast-check';

import {
  REPLY_EXCERPT_LENGTH,
  replyExcerpt,
  toReplyNotificationView,
  type ReplyNotificationSource,
  type ReplyThreadGroup,
} from './reply-notification-view.policy';

const group = (
  actorIds: string[] = [],
  firstUnreadReplyId: string | null = null,
): ReplyThreadGroup => ({
  actorIds,
  firstUnreadReplyId,
  threadMuted: false,
});

function source(overrides: Partial<ReplyNotificationSource> = {}): ReplyNotificationSource {
  return {
    replyId: 'reply-1',
    reviewId: 'review-1',
    content: 'Agree, the finale was great',
    hasSpoiler: false,
    reviewAuthorId: 'recipient',
    actor: { id: 'andrii', username: 'andrii', avatarUrl: 'a.jpg', isProfilePublic: true },
    ...overrides,
  };
}

describe('toReplyNotificationView', () => {
  it('tells the review author that someone replied to their review', () => {
    expect(toReplyNotificationView('recipient', source(), group(['andrii'], 'reply-1'))).toEqual({
      reviewId: 'review-1',
      replyId: 'reply-1',
      reason: 'your_review',
      actor: { id: 'andrii', username: 'andrii', avatarUrl: 'a.jpg', anonymous: false },
      othersCount: 0,
      excerpt: 'Agree, the finale was great',
      hasSpoiler: false,
      firstUnreadReplyId: 'reply-1',
      threadMuted: false,
    });
  });

  it('tells a reply author that someone answered them in the thread', () => {
    expect(toReplyNotificationView('oleh', source(), group(['andrii'])).reason).toBe('your_reply');
  });

  it('counts the other people in a grouped thread once each', () => {
    const view = toReplyNotificationView(
      'recipient',
      source(),
      group(['andrii', 'marta', 'marta', 'taras']),
    );
    expect(view.othersCount).toBe(2);
  });

  it('carries the mute state of the thread', () => {
    expect(
      toReplyNotificationView('recipient', source(), { ...group(), threadMuted: true }).threadMuted,
    ).toBe(true);
  });

  it('hides the text of a spoiler reply', () => {
    const view = toReplyNotificationView('recipient', source({ hasSpoiler: true }), group());
    expect(view.excerpt).toBeNull();
    expect(view.hasSpoiler).toBe(true);
  });

  it('shows a private replier without name or avatar', () => {
    const view = toReplyNotificationView(
      'recipient',
      source({
        actor: { id: 'andrii', username: 'andrii', avatarUrl: 'a.jpg', isProfilePublic: false },
      }),
      group(),
    );
    expect(view.actor).toEqual({ id: 'andrii', username: null, avatarUrl: null, anonymous: true });
  });
});

describe('replyExcerpt', () => {
  it('keeps short text and folds whitespace', () => {
    expect(replyExcerpt('  two\n\nlines  ', false)).toBe('two lines');
  });

  it('never exceeds the excerpt length, counted in characters', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'grapheme', maxLength: 400 }), (content) => {
        const excerpt = replyExcerpt(content, false) ?? '';
        expect(Array.from(excerpt).length).toBeLessThanOrEqual(REPLY_EXCERPT_LENGTH);
      }),
    );
  });

  it('cuts long text with an ellipsis', () => {
    const excerpt = replyExcerpt('я'.repeat(300), false) ?? '';
    expect(Array.from(excerpt)).toHaveLength(REPLY_EXCERPT_LENGTH);
    expect(excerpt.endsWith('…')).toBe(true);
  });
});
