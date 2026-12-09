import { Logger } from '@nestjs/common';

import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';

import {
  FOLLOWED_PEOPLE_SYNC_RUN_CAP,
  PERSON_REFRESH_AFTER_DAYS,
} from '@/modules/people/domain/constants/person-sync.constants';

import { FollowedPeopleSyncService } from './followed-people-sync.service';

const DAY_START = utcDateFromDayId('20261209');
const NOW = new Date(DAY_START.getTime() + 4.5 * 60 * 60 * 1000);

describe('FollowedPeopleSyncService', () => {
  const build = (due: number[], awaitingRetry: number) => {
    const people = {
      findFollowedDueForSync: jest.fn().mockResolvedValue(due),
      countFollowedAwaitingRetry: jest.fn().mockResolvedValue(awaitingRetry),
    };
    const jobs = { enqueueScheduledSyncs: jest.fn().mockResolvedValue(undefined) };
    const service = new FollowedPeopleSyncService(people as never, jobs as never, {
      now: () => NOW,
    });
    return { service, people, jobs };
  };

  let warn: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('queues every followed person not synced today, capped per run', async () => {
    const { service, people, jobs } = build([31, 287], 0);

    await service.dispatch();

    expect(people.findFollowedDueForSync).toHaveBeenCalledWith({
      now: NOW,
      syncedBefore: DAY_START,
      goneCheckedBefore: addUtcDays(NOW, -PERSON_REFRESH_AFTER_DAYS),
      limit: FOLLOWED_PEOPLE_SYNC_RUN_CAP,
    });
    expect(jobs.enqueueScheduledSyncs).toHaveBeenCalledWith([31, 287]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('writes one warning per run when followed people wait for a retry', async () => {
    const { service } = build([], 3);

    await service.dispatch();

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith({
      message: 'people.followed_sync.awaiting_retry',
      awaitingRetry: 3,
    });
  });
});
