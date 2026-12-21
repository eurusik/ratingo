import { emptyReactionCounts } from '../domain/entities/review-reaction.entity';

import type { ReviewReactionsService } from './review-reactions.service';
import type { ReviewRepliesService } from './review-replies.service';
import type { ReviewThreadMutesService } from './review-thread-mutes.service';
import { ReviewViewsService } from './review-views.service';
import type { ReviewsService } from './reviews.service';

describe('ReviewViewsService', () => {
  const at = new Date('2026-12-13T10:00:00Z');
  const author = {
    id: 'author-1',
    username: 'marta',
    avatarUrl: null,
    showRatings: true,
    isProfilePublic: true,
    showWatchHistory: true,
  };
  const review = {
    id: 'review-1',
    userId: 'author-1',
    mediaItemId: 'media-1',
    content: 'text',
    rating: 80,
    hasSpoiler: false,
    isDeleted: false,
    repliesCount: 1,
    reactorsCount: 1,
    authorProgress: { season: null, episode: null, finished: false },
    createdAt: at,
    updatedAt: at,
    deletedAt: null,
    author,
  };
  const reply = {
    id: 'reply-1',
    reviewId: 'review-1',
    userId: 'author-1',
    parentReplyId: null,
    replyToUsername: null,
    content: 'reply',
    hasSpoiler: false,
    isDeleted: false,
    reactorsCount: 0,
    authorProgress: { season: null, episode: null, finished: false },
    createdAt: at,
    updatedAt: at,
    author,
  };
  const liked = {
    counts: { ...emptyReactionCounts(), heart: 1 },
    reactorsCount: 1,
    mine: ['heart'],
  };

  let reviewsService: { listForMedia: jest.Mock; getById: jest.Mock };
  let repliesService: { listForReview: jest.Mock };
  let reactionsService: { statesFor: jest.Mock };
  let mutesService: { mutedAmong: jest.Mock };
  let service: ReviewViewsService;

  beforeEach(() => {
    reviewsService = {
      listForMedia: jest.fn().mockResolvedValue({ reviews: [review], total: 1 }),
      getById: jest.fn().mockResolvedValue(review),
    };
    repliesService = { listForReview: jest.fn().mockResolvedValue([reply]) };
    reactionsService = { statesFor: jest.fn().mockResolvedValue(new Map([['review-1', liked]])) };
    mutesService = { mutedAmong: jest.fn().mockResolvedValue(new Set()) };
    service = new ReviewViewsService(
      reviewsService as unknown as ReviewsService,
      repliesService as unknown as ReviewRepliesService,
      reactionsService as unknown as ReviewReactionsService,
      mutesService as unknown as ReviewThreadMutesService,
    );
  });

  it('lists review views with the viewer reactions', async () => {
    const { views, total } = await service.listForMedia({ mediaItemId: 'media-1' }, 'viewer');

    expect(total).toBe(1);
    expect(views[0].reactions).toEqual(liked);
    expect(reactionsService.statesFor).toHaveBeenCalledWith('review', ['review-1'], 'viewer');
  });

  it('gives a review nobody reacted to an empty reaction state', async () => {
    reactionsService.statesFor.mockResolvedValue(new Map());

    const view = await service.getReview('review-1', null);

    expect(view.reactions).toEqual({ counts: emptyReactionCounts(), reactorsCount: 0, mine: [] });
  });

  it('marks the threads the viewer muted', async () => {
    mutesService.mutedAmong.mockResolvedValue(new Set(['review-1']));

    const { views } = await service.listForMedia({ mediaItemId: 'media-1' }, 'viewer');
    const single = await service.getReview('review-1', 'viewer');

    expect(mutesService.mutedAmong).toHaveBeenCalledWith('viewer', ['review-1']);
    expect(views[0].threadMuted).toBe(true);
    expect(single.threadMuted).toBe(true);
  });

  it('lists reply views in the requested sort', async () => {
    reactionsService.statesFor.mockResolvedValue(new Map());

    const views = await service.listReplies('review-1', 'most_reacted', 'viewer');

    expect(repliesService.listForReview).toHaveBeenCalledWith('review-1', 'most_reacted');
    expect(reactionsService.statesFor).toHaveBeenCalledWith('reply', ['reply-1'], 'viewer');
    expect(views.map((view) => view.id)).toEqual(['reply-1']);
  });

  it('asks no reactions for a deleted reply and shows it as a tombstone', async () => {
    repliesService.listForReview.mockResolvedValue([
      { ...reply, id: 'gone', isDeleted: true },
      { ...reply, parentReplyId: 'gone' },
    ]);
    reactionsService.statesFor.mockResolvedValue(new Map());

    const views = await service.listReplies('review-1', undefined, 'viewer');

    expect(reactionsService.statesFor).toHaveBeenCalledWith('reply', ['reply-1'], 'viewer');
    expect(views[0]).toMatchObject({ id: 'gone', isDeleted: true, content: null, author: null });
    expect(views[1]).toMatchObject({ id: 'reply-1', isDeleted: false, parentReplyId: 'gone' });
  });
});
