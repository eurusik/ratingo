import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';

import {
  CREDITS_EVICTION_BATCH_SIZE,
  UNFOLLOWED_CREDITS_RETENTION_DAYS,
} from '@/modules/people/domain/constants/person-sync.constants';

import { PersonCreditsCleanupService } from './person-credits-cleanup.service';

const NOW = utcDateFromDayId('20261213');

describe('PersonCreditsCleanupService', () => {
  it('evicts in batches until a batch comes back short', async () => {
    const credits = {
      evictUnfollowed: jest
        .fn()
        .mockResolvedValueOnce(CREDITS_EVICTION_BATCH_SIZE)
        .mockResolvedValueOnce(7),
    };
    const service = new PersonCreditsCleanupService(credits as never, { now: () => NOW });

    await service.evictUnfollowed();

    expect(credits.evictUnfollowed).toHaveBeenCalledTimes(2);
    expect(credits.evictUnfollowed).toHaveBeenCalledWith({
      syncedBefore: addUtcDays(NOW, -UNFOLLOWED_CREDITS_RETENTION_DAYS),
      limit: CREDITS_EVICTION_BATCH_SIZE,
    });
  });
});
