import { Inject, Injectable, Logger } from '@nestjs/common';

import { errorMessage } from '@/common/utils/error.utils';
import { PERSON_SYNC_OUTCOME } from '@/modules/people/domain/constants/person-sync-outcome';
import { type Person } from '@/modules/people/domain/entities/person';
import {
  isRefreshDue,
  needsInteractiveSync,
} from '@/modules/people/domain/policies/person-refresh.policy';
import { type IPersonEnrichmentPort } from '@/modules/people/domain/ports/person-enrichment.port';
import {
  type IPersonSyncQueuePort,
  PERSON_SYNC_QUEUE_PORT,
  PERSON_SYNC_REASON,
} from '@/modules/people/domain/ports/person-sync-queue.port';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { PERSON_FETCH_MODE } from '@/modules/shared/contracts';

import { PersonSyncService } from './person-sync.service';

@Injectable()
export class PersonEnrichmentService implements IPersonEnrichmentPort {
  private readonly logger = new Logger(PersonEnrichmentService.name);

  private readonly pendingEnrichments = new Map<number, Promise<Person>>();

  constructor(
    private readonly personSync: PersonSyncService,
    @Inject(PERSON_SYNC_QUEUE_PORT)
    private readonly syncQueue: IPersonSyncQueuePort,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async refreshForView(person: Person): Promise<Person> {
    if (needsInteractiveSync(person, this.clock.now())) {
      return this.enrichOnce(person);
    }
    if (isRefreshDue(person, this.clock.now())) {
      void this.enqueueBackgroundSync(person.tmdbId);
    }
    return person;
  }

  private enrichOnce(stub: Person): Promise<Person> {
    const pending = this.pendingEnrichments.get(stub.tmdbId);
    if (pending !== undefined) {
      return pending;
    }
    const enrichment = this.enrich(stub).finally(() => {
      this.pendingEnrichments.delete(stub.tmdbId);
    });
    this.pendingEnrichments.set(stub.tmdbId, enrichment);
    return enrichment;
  }

  private async enrich(stub: Person): Promise<Person> {
    try {
      const result = await this.personSync.syncPerson(stub.tmdbId, PERSON_FETCH_MODE.INTERACTIVE);
      if (result.outcome === PERSON_SYNC_OUTCOME.SYNCED && result.ukrainianBiographyDeferred) {
        void this.enqueueBackgroundSync(stub.tmdbId);
      }
      return result.person ?? stub;
    } catch (error) {
      this.logger.warn({
        message: 'people.enrichment.deferred',
        tmdbId: stub.tmdbId,
        reason: errorMessage(error),
      });
      void this.enqueueBackgroundSync(stub.tmdbId);
      return stub;
    }
  }

  private async enqueueBackgroundSync(tmdbId: number): Promise<void> {
    try {
      await this.syncQueue.enqueueSync(tmdbId, PERSON_SYNC_REASON.VIEWED);
    } catch (error) {
      this.logger.warn({
        message: 'people.refresh.enqueue_failed',
        tmdbId,
        reason: errorMessage(error),
      });
    }
  }
}
