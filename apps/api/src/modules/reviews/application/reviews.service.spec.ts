import { Test, TestingModule } from '@nestjs/testing';

import { NotFoundException } from '@/common/exceptions/not-found.exception';
import { ErrorCode } from '@/common/enums/error-code.enum';
import { MediaType } from '@/common/enums/media-type.enum';
import { REVIEW_LIMITS, REVIEW_SORT } from '../domain/constants/review.constants';
import { REVIEW_REPOSITORY } from '../domain/repositories/review.repository.interface';

import { RATING_SYNC_PORT } from '@/modules/user-media/domain/ports/rating-sync.port';
import { MEDIA_PROGRESS_READER } from '@/modules/user-media/public';

import { ReviewsService } from './reviews.service';

describe('ReviewsService', () => {
  let service: ReviewsService;
  let reviewRepo: any;
  let ratingSync: any;
  let progressReader: { getProgress: jest.Mock; countTracked: jest.Mock };

  const mockReview = {
    id: 'review-id-1',
    userId: 'user-id-1',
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
  };

  const mockReviewWithAuthor = {
    ...mockReview,
    author: {
      id: 'user-id-1',
      username: 'testuser',
      avatarUrl: 'https://example.com/avatar.jpg',
      showRatings: true,
      isProfilePublic: true,
    },
  };

  beforeEach(async () => {
    reviewRepo = {
      findByMediaItem: jest.fn().mockResolvedValue({
        reviews: [mockReviewWithAuthor],
        total: 1,
      }),
      findById: jest.fn().mockResolvedValue(mockReview),
      findByIdWithAuthor: jest.fn().mockResolvedValue(mockReviewWithAuthor),
      findByUserAndMedia: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue(mockReview),
      update: jest.fn().mockResolvedValue(mockReview),
      softDelete: jest.fn().mockResolvedValue(undefined),
      hardDelete: jest.fn().mockResolvedValue(undefined),
      countUserReviewsToday: jest.fn().mockResolvedValue(0),
    };

    ratingSync = {
      syncRating: jest.fn().mockResolvedValue(undefined),
    };

    progressReader = {
      getProgress: jest.fn().mockResolvedValue(null),
      countTracked: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReviewsService,
        { provide: REVIEW_REPOSITORY, useValue: reviewRepo },
        { provide: RATING_SYNC_PORT, useValue: ratingSync },
        { provide: MEDIA_PROGRESS_READER, useValue: progressReader },
      ],
    }).compile();

    service = module.get<ReviewsService>(ReviewsService);
  });

  describe('listForMedia', () => {
    it('should return reviews with default options', async () => {
      const result = await service.listForMedia({
        mediaItemId: 'media-id-1',
      });

      expect(result.reviews).toHaveLength(1);
      expect(result.total).toBe(1);
      expect(reviewRepo.findByMediaItem).toHaveBeenCalledWith({
        mediaItemId: 'media-id-1',
        sort: REVIEW_SORT.NEWEST,
        limit: 20,
        offset: 0,
        hideSpoilers: undefined,
      });
    });

    it('should respect custom options', async () => {
      await service.listForMedia({
        mediaItemId: 'media-id-1',
        sort: REVIEW_SORT.MOST_LIKED,
        limit: 50,
        offset: 10,
        hideSpoilers: true,
      });

      expect(reviewRepo.findByMediaItem).toHaveBeenCalledWith({
        mediaItemId: 'media-id-1',
        sort: REVIEW_SORT.MOST_LIKED,
        limit: 50,
        offset: 10,
        hideSpoilers: true,
      });
    });

    it('should cap limit at MAX_PAGE_SIZE', async () => {
      await service.listForMedia({
        mediaItemId: 'media-id-1',
        limit: 500,
      });

      expect(reviewRepo.findByMediaItem).toHaveBeenCalledWith(
        expect.objectContaining({
          limit: 100,
        }),
      );
    });
  });

  describe('getById', () => {
    it('should return review with author', async () => {
      const result = await service.getById('review-id-1');

      expect(result).toEqual(mockReviewWithAuthor);
      expect(reviewRepo.findByIdWithAuthor).toHaveBeenCalledWith('review-id-1');
    });

    it('should throw NotFoundException when review not found', async () => {
      reviewRepo.findByIdWithAuthor.mockResolvedValue(null);

      await expect(service.getById('nonexistent')).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    it('should create a new review', async () => {
      const result = await service.create({
        userId: 'user-id-1',
        mediaItemId: 'media-id-1',
        content: 'Great movie!',
        rating: 85,
        hasSpoiler: false,
      });

      expect(result).toEqual(mockReview);
      expect(reviewRepo.create).toHaveBeenCalledWith({
        userId: 'user-id-1',
        mediaItemId: 'media-id-1',
        content: 'Great movie!',
        rating: 85,
        hasSpoiler: false,
        authorProgress: { season: null, episode: null, finished: false },
      });
    });

    it('should trim content', async () => {
      await service.create({
        userId: 'user-id-1',
        mediaItemId: 'media-id-1',
        content: '  Great movie!  ',
        rating: 85,
      });

      expect(reviewRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          content: 'Great movie!',
        }),
      );
    });

    it('should throw CONFLICT when user already has a review', async () => {
      reviewRepo.findByUserAndMedia.mockResolvedValue(mockReview);

      await expect(
        service.create({
          userId: 'user-id-1',
          mediaItemId: 'media-id-1',
          content: 'Another review',
          rating: 90,
        }),
      ).rejects.toThrow(
        expect.objectContaining({
          code: ErrorCode.REVIEW_ALREADY_EXISTS,
        }),
      );
    });

    it('should sync rating to user_media_state on create', async () => {
      await service.create({
        userId: 'user-id-1',
        mediaItemId: 'media-id-1',
        content: 'Great movie!',
        rating: 85,
      });

      expect(ratingSync.syncRating).toHaveBeenCalledWith('user-id-1', 'media-id-1', 85, undefined);
    });

    it('should sync rating 0 to user_media_state on create', async () => {
      await service.create({
        userId: 'user-id-1',
        mediaItemId: 'media-id-1',
        content: 'Terrible!',
        rating: 0,
      });

      expect(ratingSync.syncRating).toHaveBeenCalledWith('user-id-1', 'media-id-1', 0, undefined);
    });

    it('should forward mediaType to syncRating when provided', async () => {
      await service.create({
        userId: 'user-id-1',
        mediaItemId: 'media-id-1',
        content: 'Excellent show!',
        rating: 90,
        mediaType: MediaType.SHOW,
      });

      expect(ratingSync.syncRating).toHaveBeenCalledWith(
        'user-id-1',
        'media-id-1',
        90,
        MediaType.SHOW,
      );
    });

    it('should not fail review creation when rating sync fails', async () => {
      ratingSync.syncRating.mockRejectedValue(new Error('DB error'));

      const result = await service.create({
        userId: 'user-id-1',
        mediaItemId: 'media-id-1',
        content: 'Great movie!',
        rating: 85,
      });

      expect(result).toEqual(mockReview);
    });

    it('should throw RATE_LIMITED when daily limit exceeded', async () => {
      reviewRepo.countUserReviewsToday.mockResolvedValue(REVIEW_LIMITS.RATE_LIMIT_REVIEWS_PER_DAY);

      await expect(
        service.create({
          userId: 'user-id-1',
          mediaItemId: 'new-media',
          content: 'New review',
          rating: 75,
        }),
      ).rejects.toThrow(
        expect.objectContaining({
          code: ErrorCode.RATE_LIMITED,
        }),
      );
    });
  });

  describe('update', () => {
    it('should update review when user is author', async () => {
      const result = await service.update('review-id-1', 'user-id-1', {
        content: 'Updated content',
        rating: 90,
      });

      expect(result).toEqual(mockReview);
      expect(reviewRepo.update).toHaveBeenCalledWith('review-id-1', {
        content: 'Updated content',
        rating: 90,
      });
    });

    it('re-reads progress after the rating sync marks an untracked movie as watched', async () => {
      progressReader.getProgress
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ kind: 'movie', watched: true });
      const order: string[] = [];
      ratingSync.syncRating.mockImplementation(async () => {
        order.push('sync');
      });
      reviewRepo.update.mockImplementation(async () => {
        order.push('update');
        return mockReview;
      });

      await service.create({
        userId: 'user-id-1',
        mediaItemId: 'media-id-1',
        content: 'Loved it',
        rating: 90,
      });

      expect(order).toEqual(['sync', 'update']);
      expect(reviewRepo.update).toHaveBeenCalledWith('review-id-1', {
        authorProgress: { season: null, episode: null, finished: true },
      });
    });

    it('still returns the saved review when refreshing the progress fails', async () => {
      progressReader.getProgress
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ kind: 'movie', watched: true });
      reviewRepo.update.mockRejectedValue(new Error('db blip'));

      await expect(
        service.create({
          userId: 'user-id-1',
          mediaItemId: 'media-id-1',
          content: 'Loved it',
          rating: 90,
        }),
      ).resolves.toEqual(mockReview);
    });

    it('skips the extra write when the sync does not change the progress', async () => {
      await service.create({
        userId: 'user-id-1',
        mediaItemId: 'media-id-1',
        content: 'Loved it',
        rating: 90,
      });

      expect(reviewRepo.update).not.toHaveBeenCalled();
    });

    it('stores the author progress at writing time on create', async () => {
      progressReader.getProgress.mockResolvedValue({
        kind: 'show',
        season: 2,
        episode: 8,
        finished: false,
      });

      await service.create({
        userId: 'user-id-1',
        mediaItemId: 'media-id-1',
        content: 'Great show!',
        rating: 85,
      });

      expect(progressReader.getProgress).toHaveBeenCalledWith('user-id-1', 'media-id-1');
      expect(reviewRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ authorProgress: { season: 2, episode: 8, finished: false } }),
      );
    });

    it('keeps the progress from writing time when the text or rating changes', async () => {
      progressReader.getProgress.mockResolvedValue({ kind: 'movie', watched: true });

      await service.update('review-id-1', 'user-id-1', { content: 'Rewritten', rating: 70 });

      expect(progressReader.getProgress).not.toHaveBeenCalled();
      expect(reviewRepo.update).toHaveBeenLastCalledWith('review-id-1', {
        content: 'Rewritten',
        rating: 70,
      });
    });

    it('takes a new progress snapshot when the spoiler flag is turned on', async () => {
      progressReader.getProgress.mockResolvedValue({
        kind: 'show',
        season: 3,
        episode: 1,
        finished: false,
      });

      await service.update('review-id-1', 'user-id-1', { hasSpoiler: true });

      expect(reviewRepo.update).toHaveBeenLastCalledWith('review-id-1', {
        hasSpoiler: true,
        authorProgress: { season: 3, episode: 1, finished: false },
      });
    });

    it('leaves the snapshot alone when the spoiler flag was already on or is turned off', async () => {
      reviewRepo.findById.mockResolvedValue({ ...mockReview, hasSpoiler: true });

      await service.update('review-id-1', 'user-id-1', { hasSpoiler: true });
      await service.update('review-id-1', 'user-id-1', { hasSpoiler: false });

      expect(progressReader.getProgress).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when review not found', async () => {
      reviewRepo.findById.mockResolvedValue(null);

      await expect(
        service.update('nonexistent', 'user-id-1', { content: 'Update' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should sync rating to user_media_state on update', async () => {
      await service.update('review-id-1', 'user-id-1', { rating: 90 });

      expect(ratingSync.syncRating).toHaveBeenCalledWith('user-id-1', 'media-id-1', 90, undefined);
    });

    it('should not sync rating when only content is updated', async () => {
      await service.update('review-id-1', 'user-id-1', { content: 'Updated' });

      expect(ratingSync.syncRating).not.toHaveBeenCalled();
    });

    it('should throw FORBIDDEN when user is not author', async () => {
      await expect(
        service.update('review-id-1', 'different-user', { content: 'Update' }),
      ).rejects.toThrow(
        expect.objectContaining({
          code: ErrorCode.FORBIDDEN,
        }),
      );
    });
  });

  describe('delete', () => {
    it('should soft delete review when user is author', async () => {
      await service.delete('review-id-1', 'user-id-1');

      expect(reviewRepo.softDelete).toHaveBeenCalledWith('review-id-1');
    });

    it('should throw NotFoundException when review not found', async () => {
      reviewRepo.findById.mockResolvedValue(null);

      await expect(service.delete('nonexistent', 'user-id-1')).rejects.toThrow(NotFoundException);
    });

    it('should throw FORBIDDEN when user is not author', async () => {
      await expect(service.delete('review-id-1', 'different-user')).rejects.toThrow(
        expect.objectContaining({
          code: ErrorCode.FORBIDDEN,
        }),
      );
    });
  });

  describe('syncRatingToReview', () => {
    it('should update review rating when review exists and rating differs', async () => {
      reviewRepo.findByUserAndMedia.mockResolvedValue({ ...mockReview, rating: 70 });
      reviewRepo.update.mockResolvedValue({ ...mockReview, rating: 90 });

      await service.syncRatingToReview('user-id-1', 'media-id-1', 90);

      expect(reviewRepo.findByUserAndMedia).toHaveBeenCalledWith('user-id-1', 'media-id-1');
      expect(reviewRepo.update).toHaveBeenCalledWith('review-id-1', { rating: 90 });
    });

    it('should no-op when no review exists', async () => {
      reviewRepo.findByUserAndMedia.mockResolvedValue(null);

      await service.syncRatingToReview('user-id-1', 'media-id-1', 90);

      expect(reviewRepo.update).not.toHaveBeenCalled();
    });

    it('should no-op when review rating already matches', async () => {
      reviewRepo.findByUserAndMedia.mockResolvedValue({ ...mockReview, rating: 85 });

      await service.syncRatingToReview('user-id-1', 'media-id-1', 85);

      expect(reviewRepo.update).not.toHaveBeenCalled();
    });

    it('should handle rating 0 correctly', async () => {
      reviewRepo.findByUserAndMedia.mockResolvedValue({ ...mockReview, rating: 50 });
      reviewRepo.update.mockResolvedValue({ ...mockReview, rating: 0 });

      await service.syncRatingToReview('user-id-1', 'media-id-1', 0);

      expect(reviewRepo.update).toHaveBeenCalledWith('review-id-1', { rating: 0 });
    });

    it('should no-op when rating is null (cleared)', async () => {
      await service.syncRatingToReview('user-id-1', 'media-id-1', null);

      expect(reviewRepo.findByUserAndMedia).not.toHaveBeenCalled();
      expect(reviewRepo.update).not.toHaveBeenCalled();
    });
  });

  describe('hardDelete', () => {
    it('should hard delete review (admin)', async () => {
      await service.hardDelete('review-id-1');

      expect(reviewRepo.hardDelete).toHaveBeenCalledWith('review-id-1');
    });

    it('should throw NotFoundException when review not found', async () => {
      reviewRepo.findById.mockResolvedValue(null);

      await expect(service.hardDelete('nonexistent')).rejects.toThrow(NotFoundException);
    });
  });
});
