import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';

import { addUtcDays } from '@/common/utils/date.util';
import peopleDocsConfig from '@/config/people-docs.config';
import { PEOPLE_DOCS_READ_MODE } from '@/modules/people/domain/constants/person-document.constants';
import {
  CREDITS_EVICTION_BATCH_SIZE,
  UNFOLLOWED_CREDITS_RETENTION_DAYS,
} from '@/modules/people/domain/constants/person-sync.constants';
import {
  type IPersonCreditRepository,
  PERSON_CREDIT_REPOSITORY,
} from '@/modules/people/domain/repositories/person-credit.repository.interface';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

@Injectable()
export class PersonCreditsCleanupService {
  private readonly logger = new Logger(PersonCreditsCleanupService.name);

  constructor(
    @Inject(PERSON_CREDIT_REPOSITORY)
    private readonly credits: IPersonCreditRepository,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
    @Inject(peopleDocsConfig.KEY)
    private readonly docsConfig: ConfigType<typeof peopleDocsConfig>,
  ) {}

  async evictUnfollowed(): Promise<void> {
    const syncedBefore = addUtcDays(this.clock.now(), -UNFOLLOWED_CREDITS_RETENTION_DAYS);
    let evictedPeople = 0;
    let batch: number;
    do {
      batch = await this.credits.evictUnfollowed({
        syncedBefore,
        limit: CREDITS_EVICTION_BATCH_SIZE,
      });
      evictedPeople += batch;
    } while (batch === CREDITS_EVICTION_BATCH_SIZE);
    this.logger.log({ message: 'people.credits_eviction.finished', evictedPeople });
    if (this.dropsRowsCoveredByDocuments()) {
      await this.dropRowsCoveredByDocuments();
    }
  }

  private dropsRowsCoveredByDocuments(): boolean {
    return (
      this.docsConfig.unfollowedRowsCleanup && this.docsConfig.readMode === PEOPLE_DOCS_READ_MODE.ON
    );
  }

  private async dropRowsCoveredByDocuments(): Promise<void> {
    let droppedPeople = 0;
    let batch: number;
    do {
      batch = await this.credits.dropRowsOfUnfollowedWithDocuments(CREDITS_EVICTION_BATCH_SIZE);
      droppedPeople += batch;
    } while (batch === CREDITS_EVICTION_BATCH_SIZE);
    this.logger.log({ message: 'people.rows_covered_by_documents.dropped', droppedPeople });
  }
}
