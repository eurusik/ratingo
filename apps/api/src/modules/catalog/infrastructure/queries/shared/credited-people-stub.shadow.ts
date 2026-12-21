import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';

import { errorMessage } from '@/common/utils/error.utils';
import peopleStubsConfig from '@/config/people-stubs.config';
import {
  CREDITS_STUB_SHADOW_MAX_RUNNING,
  CREDITS_STUB_SHADOW_OUTCOME,
} from '@/modules/catalog/domain/constants/credits-stub-shadow.constants';
import {
  CREDITS_STUB_SHADOW_METRICS_PORT,
  type ICreditsStubShadowMetrics,
} from '@/modules/catalog/domain/ports/credits-stub-shadow-metrics.port';
import {
  type CreditedIdentity,
  firstCreditedPersonMismatch,
  type StoredPeople,
} from '@/modules/catalog/domain/utils/credited-person.utils';

export const CREDITED_PEOPLE_SHADOW_RANDOM = Symbol('CREDITED_PEOPLE_SHADOW_RANDOM');

@Injectable()
export class CreditedPeopleStubShadow {
  private readonly logger = new Logger(CreditedPeopleStubShadow.name);

  private running = 0;

  constructor(
    @Inject(peopleStubsConfig.KEY)
    private readonly config: ConfigType<typeof peopleStubsConfig>,
    @Inject(CREDITS_STUB_SHADOW_METRICS_PORT)
    private readonly metrics: ICreditsStubShadowMetrics,
    @Inject(CREDITED_PEOPLE_SHADOW_RANDOM)
    private readonly random: () => number,
  ) {}

  compareInBackground(
    members: readonly CreditedIdentity[],
    withStubs: StoredPeople,
    withoutStubs: () => Promise<StoredPeople>,
  ): void {
    if (
      this.random() >= this.config.shadowSample ||
      this.running >= CREDITS_STUB_SHADOW_MAX_RUNNING
    ) {
      return;
    }
    this.running += 1;
    void this.compare(members, withStubs, withoutStubs).finally(() => {
      this.running -= 1;
    });
  }

  private async compare(
    members: readonly CreditedIdentity[],
    withStubs: StoredPeople,
    withoutStubs: () => Promise<StoredPeople>,
  ): Promise<void> {
    try {
      const mismatch = firstCreditedPersonMismatch(members, withStubs, await withoutStubs());
      if (mismatch === null) {
        this.metrics.record(CREDITS_STUB_SHADOW_OUTCOME.MATCH);
        return;
      }
      this.metrics.record(mismatch.field);
      this.logger.warn({
        message: 'catalog.credits.stub_shadow_mismatch',
        tmdbId: mismatch.tmdbId,
        field: mismatch.field,
        members: members.length,
      });
    } catch (error) {
      this.metrics.record(CREDITS_STUB_SHADOW_OUTCOME.FAILED);
      this.logger.warn({
        message: 'catalog.credits.stub_shadow_failed',
        reason: errorMessage(error),
      });
    }
  }
}
