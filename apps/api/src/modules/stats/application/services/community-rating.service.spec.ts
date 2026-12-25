import type { ICommunityRatingRepository } from '@/modules/stats/domain/repositories/community-rating.repository.interface';

import { CommunityRatingService, RECALCULATION_BATCH_SIZE } from './community-rating.service';

describe('CommunityRatingService', () => {
  let repository: jest.Mocked<ICommunityRatingRepository>;
  let service: CommunityRatingService;

  beforeEach(() => {
    repository = {
      syncWithUserRatings: jest.fn().mockResolvedValue({ updated: 0, reset: 0 }),
      syncAllWithUserRatings: jest.fn().mockResolvedValue({ updated: 3, reset: 1 }),
    };
    service = new CommunityRatingService(repository);
  });

  it('recalculates each title once', async () => {
    await service.recalculate(['media-1', 'media-2', 'media-1']);

    expect(repository.syncWithUserRatings.mock.calls).toEqual([[['media-1', 'media-2']]]);
  });

  it('splits a large import into batches', async () => {
    const ids = Array.from(
      { length: RECALCULATION_BATCH_SIZE + 1 },
      (_, index) => `media-${index}`,
    );

    await service.recalculate(ids);

    const batches = repository.syncWithUserRatings.mock.calls.map(([batch]) => batch);
    expect(batches.map((batch) => batch.length)).toEqual([RECALCULATION_BATCH_SIZE, 1]);
    expect(batches.flat()).toEqual(ids);
  });

  it('does nothing without titles', async () => {
    await service.recalculate([]);

    expect(repository.syncWithUserRatings).not.toHaveBeenCalled();
  });

  it('reports how many titles a full reconciliation changed', async () => {
    await expect(service.reconcileAll()).resolves.toEqual({ updated: 3, reset: 1 });
  });
});
