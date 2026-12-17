import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';

import { errorMessage } from '@/common/utils/error.utils';
import peopleStubsConfig from '@/config/people-stubs.config';
import { PERSON_STUB_CLEANUP_BATCH_SIZE } from '@/modules/people/domain/constants/person-stub.constants';
import {
  type IPersonStubMetrics,
  PERSON_STUB_METRICS_PORT,
} from '@/modules/people/domain/ports/person-stub-metrics.port';
import {
  type IPersonRepository,
  PERSON_REPOSITORY,
  type StubCleanupBatch,
} from '@/modules/people/domain/repositories/person.repository.interface';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

interface StubCleanupTotals {
  scanned: number;
  deleted: number;
}

@Injectable()
export class PersonStubCleanupService {
  private readonly logger = new Logger(PersonStubCleanupService.name);

  constructor(
    @Inject(PERSON_REPOSITORY)
    private readonly people: Pick<IPersonRepository, 'deleteStubsCoveredByCredits'>,
    @Inject(PERSON_STUB_METRICS_PORT)
    private readonly metrics: IPersonStubMetrics,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
    @Inject(peopleStubsConfig.KEY)
    private readonly config: ConfigType<typeof peopleStubsConfig>,
  ) {}

  async deleteStubsCoveredByCredits(): Promise<void> {
    if (!this.config.cleanup) {
      return;
    }
    const totals: StubCleanupTotals = { scanned: 0, deleted: 0 };
    try {
      await this.walkStubs(totals);
    } catch (error) {
      this.logger.warn({
        message: 'people.stub_cleanup.failed',
        ...totals,
        reason: errorMessage(error),
      });
      throw error;
    }
    this.logger.log({ message: 'people.stub_cleanup.finished', ...totals });
  }

  private async walkStubs(totals: StubCleanupTotals): Promise<void> {
    const now = this.clock.now();
    let batch: StubCleanupBatch = { scanned: 0, deleted: 0, lastPersonId: null };
    do {
      batch = await this.people.deleteStubsCoveredByCredits({
        afterPersonId: batch.lastPersonId,
        limit: PERSON_STUB_CLEANUP_BATCH_SIZE,
        now,
      });
      totals.scanned += batch.scanned;
      totals.deleted += batch.deleted;
      if (batch.deleted > 0) {
        this.metrics.recordCleanup(batch.deleted);
      }
    } while (batch.scanned === PERSON_STUB_CLEANUP_BATCH_SIZE);
  }
}
