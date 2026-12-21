import * as fc from 'fast-check';

import {
  REPLY_EXCERPT_LENGTH,
  replyExcerpt,
  toReplyNotificationView,
  type ReplyNotificationSource,
} from './reply-notification-view.policy';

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
    expect(toReplyNotificationView('recipient', source(), ['andrii'])).toEqual({
      reviewId: 'review-1',
      replyId: 'reply-1',
      reason: 'your_review',
      actor: { id: 'andrii', username: 'andrii', avatarUrl: 'a.jpg', anonymous: false },
      othersCount: 0,
      excerpt: 'Agree, the finale was great',
      hasSpoiler: false,
    });
  });

  it('tells a reply author that someone answered them in the thread', () => {
    expect(toReplyNotificationView('oleh', source(), ['andrii']).reason).toBe('your_reply');
  });

  it('counts the other people in a grouped thread once each', () => {
    const view = toReplyNotificationView('recipient', source(), [
      'andrii',
      'marta',
      'marta',
      'taras',
    ]);
    expect(view.othersCount).toBe(2);
  });

  it('hides the text of a spoiler reply', () => {
    const view = toReplyNotificationView('recipient', source({ hasSpoiler: true }), []);
    expect(view.excerpt).toBeNull();
    expect(view.hasSpoiler).toBe(true);
  });

  it('shows a private replier without name or avatar', () => {
    const view = toReplyNotificationView(
      'recipient',
      source({
        actor: { id: 'andrii', username: 'andrii', avatarUrl: 'a.jpg', isProfilePublic: false },
      }),
      [],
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
