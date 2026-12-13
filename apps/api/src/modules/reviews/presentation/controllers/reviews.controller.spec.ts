import { Test, TestingModule } from '@nestjs/testing';

import { DEFAULT_PAGE_SIZE } from '@/common/constants';
import { REVIEW_SORT, VOTE_TYPE } from '@/modules/reviews/domain/constants/review.constants';
import { ReviewRepliesService } from '@/modules/reviews/application/review-replies.service';
import { ReviewReactionsService } from '@/modules/reviews/application/review-reactions.service';
import { emptyReactionCounts } from '@/modules/reviews/domain/entities/review-reaction.entity';
import { ReviewsService } from '@/modules/reviews/application/reviews.service';
import { ReviewsController } from './reviews.controller';

describe('ReviewsController', () => {
  let controller: ReviewsController;
  let reviewsService: jest.Mocked<ReviewsService>;
  let reactionsService: { statesFor: jest.Mock };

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
      ],
    }).compile();

    controller = module.get<ReviewsController>(ReviewsController);
    reviewsService = module.get(ReviewsService);
    reactionsService = module.get(ReviewReactionsService);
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
});
