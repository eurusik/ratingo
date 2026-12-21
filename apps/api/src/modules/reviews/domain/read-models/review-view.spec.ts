import { emptyReactionCounts } from '../entities/review-reaction.entity';
import type { ReviewReplyWithAuthor } from '../entities/review-reply.entity';
import type { ReviewWithAuthor } from '../entities/review.entity';

import { toReplyView, toReviewView } from './review-view';

const at = { getTime: (): number => 0 } as Date;
const noReactions = { counts: emptyReactionCounts(), reactorsCount: 0, mine: [] };
const author = {
  id: 'author-1',
  username: 'marta',
  avatarUrl: 'https://img.example/marta.jpg',
  showRatings: true,
  isProfilePublic: true,
  showWatchHistory: true,
};

function review(overrides: Partial<ReviewWithAuthor> = {}): ReviewWithAuthor {
  return {
    id: 'review-1',
    userId: 'author-1',
    mediaItemId: 'media-1',
    content: 'text',
    rating: 80,
    hasSpoiler: false,
    isDeleted: false,
    repliesCount: 2,
    reactorsCount: 0,
    authorProgress: { season: 2, episode: 7, finished: false },
    createdAt: at,
    updatedAt: at,
    deletedAt: null,
    author,
    ...overrides,
  };
}

function reply(overrides: Partial<ReviewReplyWithAuthor> = {}): ReviewReplyWithAuthor {
  return {
    id: 'reply-1',
    reviewId: 'review-1',
    userId: 'author-1',
    parentReplyId: null,
    replyToUsername: null,
    replyToIsPublic: false,
    content: 'reply',
    hasSpoiler: true,
    isDeleted: false,
    reactorsCount: 0,
    authorProgress: { season: 5, episode: 16, finished: true },
    createdAt: at,
    updatedAt: at,
    author,
    ...overrides,
  };
}

describe('toReviewView', () => {
  it('shows the author, rating and progress of an open profile', () => {
    const view = toReviewView(review(), noReactions);

    expect(view.author).toEqual({
      id: 'author-1',
      username: 'marta',
      avatarUrl: 'https://img.example/marta.jpg',
      anonymous: false,
      showRatings: true,
    });
    expect(view.rating).toBe(80);
    expect(view.authorProgress).toEqual({ season: 2, episode: 7, finished: false });
    expect(view.spoiler).toBeNull();
  });

  it('anonymises a private author and hides their progress', () => {
    const view = toReviewView(
      review({ hasSpoiler: true, author: { ...author, isProfilePublic: false } }),
      noReactions,
    );

    expect(view.author.username).toBeNull();
    expect(view.author.anonymous).toBe(true);
    expect(view.author.avatarUrl).toBeNull();
    expect(view.authorProgress).toBeNull();
    expect(view.spoiler).toEqual({ kind: 'unknown' });
  });

  it('hides the rating when the author hides ratings', () => {
    expect(
      toReviewView(review({ author: { ...author, showRatings: false } }), noReactions).rating,
    ).toBeNull();
  });
});

describe('toReplyView', () => {
  it('shows the @username only when that person has a public profile', () => {
    expect(
      toReplyView(reply({ replyToUsername: 'marta', replyToIsPublic: true }), noReactions)
        .replyToUsername,
    ).toBe('marta');
    expect(
      toReplyView(reply({ replyToUsername: 'marta', replyToIsPublic: false }), noReactions)
        .replyToUsername,
    ).toBeNull();
  });

  it('keeps a spoiler blurred until the viewer finishes when the author had finished', () => {
    expect(toReplyView(reply(), noReactions).spoiler).toEqual({ kind: 'finished' });
  });

  it('blurs a spoiler for everyone when the author progress is unknown', () => {
    const view = toReplyView(
      reply({ authorProgress: { season: null, episode: null, finished: false } }),
      noReactions,
    );

    expect(view.authorProgress).toBeNull();
    expect(view.spoiler).toEqual({ kind: 'unknown' });
  });

  it('hides progress when the author hides their watch history', () => {
    const view = toReplyView(
      reply({ author: { ...author, showWatchHistory: false } }),
      noReactions,
    );

    expect(view.authorProgress).toBeNull();
    expect(view.spoiler).toEqual({ kind: 'unknown' });
    expect(view.author?.username).toBe('marta');
  });

  it('turns a deleted reply into a tombstone without its text, author, reactions or progress', () => {
    const reacted = { ...noReactions, reactorsCount: 3, mine: ['heart' as const] };
    const view = toReplyView(
      reply({
        isDeleted: true,
        parentReplyId: 'root',
        replyToUsername: 'marta',
        replyToIsPublic: true,
      }),
      reacted,
    );

    expect(view).toMatchObject({
      isDeleted: true,
      parentReplyId: 'root',
      content: null,
      author: null,
      replyToUsername: null,
      hasSpoiler: false,
      authorProgress: null,
      spoiler: null,
      reactions: { reactorsCount: 0, mine: [] },
    });
    expect(view.updatedAt).toBe(view.createdAt);
  });

  it('marks a live reply as not deleted', () => {
    expect(toReplyView(reply(), noReactions).isDeleted).toBe(false);
  });
});
