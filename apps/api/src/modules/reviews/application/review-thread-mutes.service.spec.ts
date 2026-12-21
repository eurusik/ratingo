import { ErrorCode } from '@/common/enums/error-code.enum';

import type { IReviewThreadMuteRepository } from '../domain/repositories/review-thread-mute.repository.interface';
import type { IReviewRepository } from '../domain/repositories/review.repository.interface';

import { ReviewThreadMutesService } from './review-thread-mutes.service';

describe('ReviewThreadMutesService', () => {
  let muteRepo: jest.Mocked<IReviewThreadMuteRepository>;
  let reviewRepo: { findById: jest.Mock };
  let service: ReviewThreadMutesService;

  beforeEach(() => {
    muteRepo = {
      mute: jest.fn().mockResolvedValue(undefined),
      unmute: jest.fn().mockResolvedValue(undefined),
      mutedReviewIds: jest.fn().mockResolvedValue(new Set(['review-1'])),
    };
    reviewRepo = { findById: jest.fn().mockResolvedValue({ id: 'review-1', isDeleted: false }) };
    service = new ReviewThreadMutesService(muteRepo, reviewRepo as unknown as IReviewRepository);
  });

  it('mutes and unmutes a live review thread', async () => {
    await expect(service.mute('user-1', 'review-1')).resolves.toBe(true);
    await expect(service.unmute('user-1', 'review-1')).resolves.toBe(false);

    expect(muteRepo.mute).toHaveBeenCalledWith('user-1', 'review-1');
    expect(muteRepo.unmute).toHaveBeenCalledWith('user-1', 'review-1');
  });

  it('answers not found for a deleted review', async () => {
    reviewRepo.findById.mockResolvedValue({ id: 'review-1', isDeleted: true });

    await expect(service.mute('user-1', 'review-1')).rejects.toMatchObject({
      code: ErrorCode.REVIEW_NOT_FOUND,
    });
    expect(muteRepo.mute).not.toHaveBeenCalled();
  });

  it('never looks up mutes for guests', async () => {
    await expect(service.mutedAmong(null, ['review-1'])).resolves.toEqual(new Set());
    expect(muteRepo.mutedReviewIds).not.toHaveBeenCalled();
  });
});
