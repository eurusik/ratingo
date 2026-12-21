import { Test, TestingModule } from '@nestjs/testing';

import { VOTE_TYPE, REPORT_REASON } from '@/modules/reviews/domain/constants/review.constants';
import { ReviewRepliesService } from '@/modules/reviews/application/review-replies.service';
import { ReviewThreadMutesService } from '@/modules/reviews/application/review-thread-mutes.service';
import { ReviewReactionsService } from '@/modules/reviews/application/review-reactions.service';
import { ReviewReportsService } from '@/modules/reviews/application/review-reports.service';
import { ReviewVotesService } from '@/modules/reviews/application/review-votes.service';
import { ReviewsService } from '@/modules/reviews/application/reviews.service';
import { emptyReactionCounts } from '@/modules/reviews/domain/entities/review-reaction.entity';
import { UserReviewsController } from './user-reviews.controller';

describe('UserReviewsController', () => {
  let controller: UserReviewsController;
  let reviewsService: jest.Mocked<ReviewsService>;
  let votesService: jest.Mocked<ReviewVotesService>;
  let reactionsService: { react: jest.Mock; unreact: jest.Mock };

  const mockUser = { id: 'user-id-1' };

  const mockReview = {
    id: 'review-id-1',
    userId: 'user-id-1',
    mediaItemId: 'media-id-1',
    content: 'Great movie!',
    rating: 85,
    hasSpoiler: false,
    isDeleted: false,
    likesCount: 0,
    dislikesCount: 0,
    repliesCount: 0,
    reactorsCount: 0,
    authorProgress: { season: null, episode: null, finished: false },
    createdAt: new Date('2024-01-15T10:00:00Z'),
    updatedAt: new Date('2024-01-15T10:00:00Z'),
    deletedAt: null,
  };

  const noReactions = { counts: emptyReactionCounts(), reactorsCount: 0, mine: [] };

  beforeEach(async () => {
    const mockReviewsService = {
      create: jest.fn().mockResolvedValue(mockReview),
      getUserReviewForMedia: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue(mockReview),
      delete: jest.fn().mockResolvedValue(undefined),
    };

    const mockVotesService = {
      vote: jest.fn().mockResolvedValue({ action: 'added', currentVote: VOTE_TYPE.LIKE }),
      unvote: jest.fn().mockResolvedValue({ action: 'removed', currentVote: null }),
    };

    const mockRepliesService = {
      create: jest.fn().mockResolvedValue({
        id: 'reply-id-1',
        reviewId: 'review-id-1',
        userId: 'user-id-1',
        parentReplyId: null,
        content: 'Nice review!',
        createdAt: new Date('2024-01-15T11:00:00Z'),
        updatedAt: new Date('2024-01-15T11:00:00Z'),
      }),
      delete: jest.fn().mockResolvedValue(undefined),
    };

    const mockReportsService = {
      create: jest.fn().mockResolvedValue({
        id: 'report-id-1',
        reviewId: 'review-id-1',
        reporterId: 'user-id-1',
        reason: REPORT_REASON.SPAM,
        details: null,
        status: 'pending',
        createdAt: new Date('2024-01-15T12:00:00Z'),
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UserReviewsController],
      providers: [
        { provide: ReviewsService, useValue: mockReviewsService },
        { provide: ReviewVotesService, useValue: mockVotesService },
        { provide: ReviewRepliesService, useValue: mockRepliesService },
        {
          provide: ReviewThreadMutesService,
          useValue: {
            mute: jest.fn().mockResolvedValue(true),
            unmute: jest.fn().mockResolvedValue(false),
            mutedAmong: jest.fn().mockResolvedValue(new Set()),
          },
        },
        { provide: ReviewReportsService, useValue: mockReportsService },
        {
          provide: ReviewReactionsService,
          useValue: {
            react: jest.fn().mockResolvedValue({
              counts: { ...emptyReactionCounts(), fire: 1 },
              reactorsCount: 1,
              mine: ['fire'],
            }),
            unreact: jest.fn().mockResolvedValue(noReactions),
          },
        },
      ],
    }).compile();

    controller = module.get<UserReviewsController>(UserReviewsController);
    reviewsService = module.get(ReviewsService);
    votesService = module.get(ReviewVotesService);
    reactionsService = module.get(ReviewReactionsService);
  });

  describe('create', () => {
    it('should create review and return mutation response', async () => {
      const result = await controller.create(mockUser, {
        mediaItemId: 'media-id-1',
        content: 'Great movie!',
        rating: 85,
        hasSpoiler: false,
      });

      expect(result).toEqual({
        id: 'review-id-1',
        mediaItemId: 'media-id-1',
        content: 'Great movie!',
        rating: 85,
        hasSpoiler: false,
        createdAt: mockReview.createdAt,
        updatedAt: mockReview.updatedAt,
      });
      expect(reviewsService.create).toHaveBeenCalledWith({
        userId: 'user-id-1',
        mediaItemId: 'media-id-1',
        content: 'Great movie!',
        rating: 85,
        hasSpoiler: false,
      });
    });

    it('should pass hasSpoiler correctly', async () => {
      await controller.create(mockUser, {
        mediaItemId: 'media-id-1',
        content: 'Spoiler alert!',
        rating: 70,
        hasSpoiler: true,
      });

      expect(reviewsService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          hasSpoiler: true,
        }),
      );
    });
  });

  describe('getMyReviewForMedia', () => {
    it('should return null when no review exists', async () => {
      reviewsService.getUserReviewForMedia.mockResolvedValue(null);

      const result = await controller.getMyReviewForMedia(mockUser, 'media-id-1');

      expect(result).toBeNull();
      expect(reviewsService.getUserReviewForMedia).toHaveBeenCalledWith('user-id-1', 'media-id-1');
    });

    it('should return mutation response when review exists', async () => {
      reviewsService.getUserReviewForMedia.mockResolvedValue(mockReview);

      const result = await controller.getMyReviewForMedia(mockUser, 'media-id-1');

      expect(result).toEqual({
        id: 'review-id-1',
        mediaItemId: 'media-id-1',
        content: 'Great movie!',
        rating: 85,
        hasSpoiler: false,
        createdAt: mockReview.createdAt,
        updatedAt: mockReview.updatedAt,
      });
    });
  });

  describe('update', () => {
    it('should update review and return mutation response', async () => {
      const updatedReview = { ...mockReview, content: 'Updated content', rating: 90 };
      reviewsService.update.mockResolvedValue(updatedReview);

      const result = await controller.update(mockUser, 'review-id-1', {
        content: 'Updated content',
        rating: 90,
      });

      expect(result.content).toBe('Updated content');
      expect(result.rating).toBe(90);
      expect(reviewsService.update).toHaveBeenCalledWith('review-id-1', 'user-id-1', {
        content: 'Updated content',
        rating: 90,
        hasSpoiler: undefined,
      });
    });

    it('should allow partial updates', async () => {
      await controller.update(mockUser, 'review-id-1', {
        content: 'Only content updated',
      });

      expect(reviewsService.update).toHaveBeenCalledWith('review-id-1', 'user-id-1', {
        content: 'Only content updated',
        rating: undefined,
        hasSpoiler: undefined,
      });
    });
  });

  describe('delete', () => {
    it('should delete review', async () => {
      await controller.delete(mockUser, 'review-id-1');

      expect(reviewsService.delete).toHaveBeenCalledWith('review-id-1', 'user-id-1');
    });
  });

  describe('vote', () => {
    it('should add vote and return result', async () => {
      const result = await controller.vote(mockUser, 'review-id-1', {
        voteType: VOTE_TYPE.LIKE,
      });

      expect(result).toEqual({
        action: 'added',
        currentVote: VOTE_TYPE.LIKE,
      });
      expect(votesService.vote).toHaveBeenCalledWith('user-id-1', 'review-id-1', VOTE_TYPE.LIKE);
    });

    it('reports the real vote after a dislike', async () => {
      votesService.vote.mockResolvedValue({
        action: 'removed',
        currentVote: null,
      });

      const result = await controller.vote(mockUser, 'review-id-1', {
        voteType: VOTE_TYPE.DISLIKE,
      });

      expect(result).toEqual({ action: 'removed', currentVote: null });
    });
  });

  describe('unvote', () => {
    it('should remove vote and return result', async () => {
      const result = await controller.unvote(mockUser, 'review-id-1');

      expect(result).toEqual({
        action: 'removed',
        currentVote: null,
      });
      expect(votesService.unvote).toHaveBeenCalledWith('user-id-1', 'review-id-1');
    });
  });

  describe('reactions', () => {
    it('reacts to a review and answers the new state', async () => {
      const result = await controller.reactToReview(mockUser, 'review-id-1', { reaction: 'fire' });

      expect(reactionsService.react).toHaveBeenCalledWith(
        'user-id-1',
        { kind: 'review', id: 'review-id-1' },
        'fire',
      );
      expect(result).toEqual({
        reactions: { heart: 0, laugh: 0, wow: 0, sad: 0, fire: 1, think: 0 },
        reactorsCount: 1,
        myReactions: ['fire'],
      });
    });

    it('removes a reaction from a reply', async () => {
      const result = await controller.unreactToReply(mockUser, 'reply-1', { reaction: 'sad' });

      expect(reactionsService.unreact).toHaveBeenCalledWith(
        'user-id-1',
        { kind: 'reply', id: 'reply-1' },
        'sad',
      );
      expect(result.myReactions).toEqual([]);
    });

    it('routes reply reactions and review un-reactions to the right target', async () => {
      await controller.reactToReply(mockUser, 'reply-1', { reaction: 'think' });
      await controller.unreactToReview(mockUser, 'review-id-1', { reaction: 'heart' });

      expect(reactionsService.react).toHaveBeenCalledWith(
        'user-id-1',
        { kind: 'reply', id: 'reply-1' },
        'think',
      );
      expect(reactionsService.unreact).toHaveBeenCalledWith(
        'user-id-1',
        { kind: 'review', id: 'review-id-1' },
        'heart',
      );
    });
  });

  describe('thread mute', () => {
    it('answers the new mute state', async () => {
      await expect(controller.muteThread(mockUser, 'review-id-1')).resolves.toEqual({
        threadMuted: true,
      });
      await expect(controller.unmuteThread(mockUser, 'review-id-1')).resolves.toEqual({
        threadMuted: false,
      });
    });
  });
});
