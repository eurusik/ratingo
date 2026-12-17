import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';

import {
  CREDITS_EVICTION_BATCH_SIZE,
  UNFOLLOWED_CREDITS_RETENTION_DAYS,
} from '@/modules/people/domain/constants/person-sync.constants';

import { PEOPLE_DOCS_READ_MODE } from '@/modules/people/domain/constants/person-document.constants';
import { peopleDocsSettingsOf } from '@/modules/people/testing/person-document-fakes.testing';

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
    const service = new PersonCreditsCleanupService(
      credits as never,
      { now: () => NOW },
      peopleDocsSettingsOf(),
    );

    await service.evictUnfollowed();

    expect(credits.evictUnfollowed).toHaveBeenCalledTimes(2);
    expect(credits.evictUnfollowed).toHaveBeenCalledWith({
      syncedBefore: addUtcDays(NOW, -UNFOLLOWED_CREDITS_RETENTION_DAYS),
      limit: CREDITS_EVICTION_BATCH_SIZE,
    });
  });

  describe('rows of unfollowed people that have a document', () => {
    const cleanupWith = (settings: Parameters<typeof peopleDocsSettingsOf>[0]) => {
      const credits = {
        evictUnfollowed: jest.fn().mockResolvedValue(0),
        dropRowsOfUnfollowedWithDocuments: jest
          .fn()
          .mockResolvedValueOnce(CREDITS_EVICTION_BATCH_SIZE)
          .mockResolvedValueOnce(3),
      };
      const service = new PersonCreditsCleanupService(
        credits as never,
        { now: () => NOW },
        peopleDocsSettingsOf(settings),
      );
      return { credits, service };
    };

    it('stays untouched by default, even with documents read', async () => {
      const { credits, service } = cleanupWith({ readMode: PEOPLE_DOCS_READ_MODE.ON });

      await service.evictUnfollowed();

      expect(credits.dropRowsOfUnfollowedWithDocuments).not.toHaveBeenCalled();
    });

    it('stays untouched while documents are not read, even when turned on', async () => {
      const { credits, service } = cleanupWith({
        readMode: PEOPLE_DOCS_READ_MODE.SHADOW,
        unfollowedRowsCleanup: true,
      });

      await service.evictUnfollowed();

      expect(credits.dropRowsOfUnfollowedWithDocuments).not.toHaveBeenCalled();
    });

    it('drops them in batches when turned on with documents read', async () => {
      const { credits, service } = cleanupWith({
        readMode: PEOPLE_DOCS_READ_MODE.ON,
        unfollowedRowsCleanup: true,
      });

      await service.evictUnfollowed();

      expect(credits.dropRowsOfUnfollowedWithDocuments).toHaveBeenCalledTimes(2);
      expect(credits.dropRowsOfUnfollowedWithDocuments).toHaveBeenCalledWith(
        CREDITS_EVICTION_BATCH_SIZE,
      );
    });
  });
});
