import { Inject, Injectable, Logger } from '@nestjs/common';

import { addUtcDays, startOfUtcDay } from '@/common/utils/date.util';
import {
  FOLLOWED_PEOPLE_SYNC_RUN_CAP,
  PERSON_REFRESH_AFTER_DAYS,
} from '@/modules/people/domain/constants/person-sync.constants';
import {
  type IPersonJobQueuePort,
  PERSON_JOB_QUEUE_PORT,
} from '@/modules/people/domain/ports/person-job-queue.port';
import {
  type IPersonRepository,
  PERSON_REPOSITORY,
} from '@/modules/people/domain/repositories/person.repository.interface';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

@Injectable()
export class FollowedPeopleSyncService {
  private readonly logger = new Logger(FollowedPeopleSyncService.name);

  constructor(
    @Inject(PERSON_REPOSITORY)
    private readonly people: IPersonRepository,
    @Inject(PERSON_JOB_QUEUE_PORT)
    private readonly jobs: IPersonJobQueuePort,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async dispatch(): Promise<void> {
    const now = this.clock.now();
    const dueTmdbIds = await this.people.findFollowedDueForSync({
      now,
      syncedBefore: startOfUtcDay(now),
      goneCheckedBefore: addUtcDays(now, -PERSON_REFRESH_AFTER_DAYS),
      limit: FOLLOWED_PEOPLE_SYNC_RUN_CAP,
    });
    await this.jobs.enqueueScheduledSyncs(dueTmdbIds);
    const awaitingRetry = await this.people.countFollowedAwaitingRetry(now);
    this.logger.log({
      message: 'people.followed_sync.dispatched',
      queued: dueTmdbIds.length,
      reachedRunCap: dueTmdbIds.length >= FOLLOWED_PEOPLE_SYNC_RUN_CAP,
    });
    if (awaitingRetry > 0) {
      this.logger.warn({ message: 'people.followed_sync.awaiting_retry', awaitingRetry });
    }
  }
}
