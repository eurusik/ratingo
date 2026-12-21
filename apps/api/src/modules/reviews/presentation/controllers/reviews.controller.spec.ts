import { Test, TestingModule } from '@nestjs/testing';

import { DEFAULT_PAGE_SIZE } from '@/common/constants';
import { REVIEW_SORT, VOTE_TYPE } from '@/modules/reviews/domain/constants/review.constants';
import { ReviewRepliesService } from '@/modules/reviews/application/review-replies.service';
import { ReviewThreadMutesService } from '@/modules/reviews/application/review-thread-mutes.service';
import { ReviewReactionsService } from '@/modules/reviews/application/review-reactions.service';
import { emptyReactionCounts } from '@/modules/reviews/domain/entities/review-reaction.entity';
import { ReviewsService } from '@/modules/reviews/application/reviews.service';
import { ReviewViewsService } from '@/modules/reviews/application/review-views.service';
import { ReviewsController } from './reviews.controller';

describe('ReviewsController', () => {
  let controller: ReviewsController;
  let reviewsService: jest.Mocked<ReviewsService>;
  let reactionsService: { statesFor: jest.Mock; listReactors: jest.Mock };
  let repliesService: { listForReview: jest.Mock };

  const mockUser = { id: 'user-id-1' };

  const mockReviewWithAuthor = {
    id: 'review-id-1',
    userId: 'author-id',
    mediaItemId: 'media-id-1',
    content: 'Great movie!',
    rating: 85,
    hasSpoiler: false,
    isDeleted: false,
    likesCount: 10,
    dislikesCount: 2,
    repliesCount: 3,
    reactorsCount: 0,
    authorProgress: { season: null, episode: null, finished: false },
    createdAt: new Date('2024-01-15T10:00:00Z'),
    updatedAt: new Date('2024-01-15T10:00:00Z'),
    deletedAt: null,
    author: {
      id: 'author-id',
      username: 'testuser',
      avatarUrl: 'https://example.com/avatar.jpg',
      showRatings: true,
      isProfilePublic: true,
      showWatchHistory: true,
    },
  };

  const likedByViewer = new Map([
    [
      'review-id-1',
      {
        counts: { ...emptyReactionCounts(), heart: 4, laugh: 1 },
        reactorsCount: 4,
        mine: ['heart'],
      },
    ],
  ]);

  beforeEach(async () => {
    const mockReviewsService = {
      listForMedia: jest.fn().mockResolvedValue({
        reviews: [mockReviewWithAuthor],
        total: 1,
      }),
      getById: jest.fn().mockResolvedValue(mockReviewWithAuthor),
    };

    const mockReactionsService = {
      statesFor: jest.fn().mockResolvedValue(new Map()),
      listReactors: jest.fn().mockResolvedValue({
        counts: emptyReactionCounts(),
        hiddenCount: 0,
        data: [],
        nextCursor: null,
      }),
    };

    const mockRepliesService = {
      listForReview: jest.fn().mockResolvedValue([]),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ReviewsController],
      providers: [
        { provide: ReviewsService, useValue: mockReviewsService },
        { provide: ReviewReactionsService, useValue: mockReactionsService },
        { provide: ReviewRepliesService, useValue: mockRepliesService },
        {
          provide: ReviewThreadMutesService,
          useValue: {
            mute: jest.fn().mockResolvedValue(true),
            unmute: jest.fn().mockResolvedValue(false),
            mutedAmong: jest.fn().mockResolvedValue(new Set()),
          },
        },
        ReviewViewsService,
      ],
    }).compile();

    controller = module.get<ReviewsController>(ReviewsController);
    reviewsService = module.get(ReviewsService);
    reactionsService = module.get(ReviewReactionsService);
    repliesService = module.get(ReviewRepliesService);
  });

  describe('listForMedia', () => {
    it('should return reviews list with default pagination', async () => {
      const result = await controller.listForMedia('media-id-1', {}, null);

      expect(result.data).toHaveLength(1);
      expect(result.meta).toEqual({
        total: 1,
        limit: DEFAULT_PAGE_SIZE,
        offset: 0,
      });
      expect(reviewsService.listForMedia).toHaveBeenCalledWith({
        mediaItemId: 'media-id-1',
        sort: undefined,
        limit: undefined,
        offset: undefined,
        hideSpoilers: undefined,
      });
    });

    it('should pass query options to service', async () => {
      await controller.listForMedia(
        'media-id-1',
        {
          sort: REVIEW_SORT.MOST_LIKED,
          limit: 50,
          offset: 10,
          hideSpoilers: true,
        },
        null,
      );

      expect(reviewsService.listForMedia).toHaveBeenCalledWith({
        mediaItemId: 'media-id-1',
        sort: REVIEW_SORT.MOST_LIKED,
        limit: 50,
        offset: 10,
        hideSpoilers: true,
      });
    });

    it('answers likes and the current vote from heart reactions', async () => {
      reactionsService.statesFor.mockResolvedValue(likedByViewer);

      const result = await controller.listForMedia('media-id-1', {}, mockUser);

      expect(reactionsService.statesFor).toHaveBeenCalledWith(
        'review',
        ['review-id-1'],
        'user-id-1',
      );
      expect(result.data[0].likesCount).toBe(4);
      expect(result.data[0].dislikesCount).toBe(0);
      expect(result.data[0].currentUserVote).toBe(VOTE_TYPE.LIKE);
    });

    it('asks for reactions without a viewer for guests', async () => {
      await controller.listForMedia('media-id-1', {}, null);

      expect(reactionsService.statesFor).toHaveBeenCalledWith('review', ['review-id-1'], null);
    });

    it('should map review to response DTO correctly', async () => {
      const result = await controller.listForMedia('media-id-1', {}, null);
      const reviewDto = result.data[0];

      expect(reviewDto).toEqual({
        id: 'review-id-1',
        mediaItemId: 'media-id-1',
        content: 'Great movie!',
        rating: 85,
        hasSpoiler: false,
        likesCount: 0,
        dislikesCount: 0,
        repliesCount: 3,
        reactions: { heart: 0, laugh: 0, wow: 0, sad: 0, fire: 0, think: 0 },
        reactorsCount: 0,
        myReactions: [],
        threadMuted: false,
        authorProgress: null,
        spoiler: null,
        createdAt: mockReviewWithAuthor.createdAt,
        updatedAt: mockReviewWithAuthor.updatedAt,
        author: {
          id: 'author-id',
          username: 'testuser',
          avatarUrl: 'https://example.com/avatar.jpg',
          showRatings: true,
          isProfilePublic: true,
        },
        currentUserVote: null,
      });
    });

    it('should hide rating when author has showRatings=false', async () => {
      reviewsService.listForMedia.mockResolvedValue({
        reviews: [
          {
            ...mockReviewWithAuthor,
            author: { ...mockReviewWithAuthor.author, showRatings: false },
          },
        ],
        total: 1,
      });

      const result = await controller.listForMedia('media-id-1', {}, null);

      expect(result.data[0].rating).toBeNull();
    });

    it('should anonymize author when isProfilePublic=false', async () => {
      reviewsService.listForMedia.mockResolvedValue({
        reviews: [
          {
            ...mockReviewWithAuthor,
            author: { ...mockReviewWithAuthor.author, isProfilePublic: false },
          },
        ],
        total: 1,
      });

      const result = await controller.listForMedia('media-id-1', {}, null);

      expect(result.data[0].author.username).toBe('Анонім');
      expect(result.data[0].author.avatarUrl).toBeNull();
    });
  });

  describe('getById', () => {
    it('should return single review', async () => {
      const result = await controller.getById('review-id-1', null);

      expect(result.id).toBe('review-id-1');
      expect(result.content).toBe('Great movie!');
      expect(reviewsService.getById).toHaveBeenCalledWith('review-id-1');
    });

    it('marks the vote as like when the viewer gave a heart', async () => {
      reactionsService.statesFor.mockResolvedValue(likedByViewer);

      const result = await controller.getById('review-id-1', mockUser);

      expect(reactionsService.statesFor).toHaveBeenCalledWith(
        'review',
        ['review-id-1'],
        'user-id-1',
      );
      expect(result.currentUserVote).toBe(VOTE_TYPE.LIKE);
    });

    it('returns no vote when the viewer gave no heart', async () => {
      const result = await controller.getById('review-id-1', mockUser);

      expect(result.currentUserVote).toBeNull();
    });
  });

  describe('listReplies', () => {
    const reply = {
      id: 'reply-1',
      reviewId: 'review-id-1',
      userId: 'replier',
      parentReplyId: null,
      replyToUsername: null,
      content: 'Wait until S2E7',
      hasSpoiler: true,
      isDeleted: false,
      reactorsCount: 2,
      authorProgress: { season: 2, episode: 7, finished: false },
      createdAt: new Date('2026-12-13T10:00:00Z'),
      updatedAt: new Date('2026-12-13T10:00:00Z'),
      author: {
        id: 'replier',
        username: 'marta',
        avatarUrl: null,
        isProfilePublic: true,
        showWatchHistory: true,
      },
    };

    it('passes the sort and enriches each reply with reactions and progress', async () => {
      repliesService.listForReview.mockResolvedValue([reply]);
      reactionsService.statesFor.mockResolvedValue(
        new Map([
          [
            'reply-1',
            { counts: { ...emptyReactionCounts(), laugh: 2 }, reactorsCount: 2, mine: ['laugh'] },
          ],
        ]),
      );

      const [dto] = await controller.listReplies('review-id-1', { sort: 'most_reacted' }, mockUser);

      expect(repliesService.listForReview).toHaveBeenCalledWith('review-id-1', 'most_reacted');
      expect(reactionsService.statesFor).toHaveBeenCalledWith('reply', ['reply-1'], 'user-id-1');
      expect(dto).toMatchObject({
        hasSpoiler: true,
        reactions: { laugh: 2 },
        reactorsCount: 2,
        myReactions: ['laugh'],
        authorProgress: { season: 2, episode: 7, finished: false },
        spoiler: { kind: 'episode', season: 2, episode: 7 },
      });
    });

    it('hides the progress of an author who hides their watch history', async () => {
      repliesService.listForReview.mockResolvedValue([
        { ...reply, author: { ...reply.author, showWatchHistory: false } },
      ]);

      const [dto] = await controller.listReplies('review-id-1', {}, null);

      expect(dto.authorProgress).toBeNull();
      expect(dto.spoiler).toEqual({ kind: 'unknown', season: null, episode: null });
      expect(dto.myReactions).toEqual([]);
    });
  });

  describe('reactors', () => {
    it('decodes the cursor and encodes the next one', async () => {
      const next = {
        reactedAt: new Date('2026-12-13T10:00:00.000Z'),
        userId: '123e4567-e89b-12d3-a456-426614174000',
      };
      reactionsService.listReactors.mockResolvedValue({
        counts: emptyReactionCounts(),
        hiddenCount: 1,
        data: [],
        nextCursor: next,
      });

      const first = await controller.listReplyReactors('reply-1', { reaction: 'laugh' });
      expect(reactionsService.listReactors).toHaveBeenCalledWith(
        { kind: 'reply', id: 'reply-1' },
        { reaction: 'laugh', cursor: undefined, limit: 20 },
      );
      expect(first.hiddenCount).toBe(1);

      await controller.listReviewReactors('review-id-1', {
        cursor: first.nextCursor ?? undefined,
        limit: 5,
      });
      expect(reactionsService.listReactors).toHaveBeenLastCalledWith(
        { kind: 'review', id: 'review-id-1' },
        { reaction: undefined, cursor: next, limit: 5 },
      );
    });
  });
});
