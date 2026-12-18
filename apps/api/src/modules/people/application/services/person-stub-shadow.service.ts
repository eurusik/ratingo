import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';

import { errorMessage } from '@/common/utils/error.utils';
import peopleStubsConfig from '@/config/people-stubs.config';
import {
  PERSON_STUB_SHADOW_MAX_RUNNING,
  PERSON_STUB_SHADOW_OUTCOME,
  type PersonStubShadowOutcome,
} from '@/modules/people/domain/constants/person-stub.constants';
import { isPersonStub, type Person } from '@/modules/people/domain/entities/person';
import {
  isUnsavedPerson,
  STUB_IDENTITY_FIELD,
  type StubIdentityField,
  stubIdentityMismatch,
} from '@/modules/people/domain/policies/credited-person.policy';
import {
  type IPersonStubMetrics,
  PERSON_STUB_METRICS_PORT,
} from '@/modules/people/domain/ports/person-stub-metrics.port';
import {
  type ITitleCreditsRepository,
  TITLE_CREDITS_REPOSITORY,
} from '@/modules/people/domain/repositories/title-credits.repository.interface';

import { PERSON_DOC_SHADOW_RANDOM } from './person-doc-shadow.service';

const OUTCOME_BY_FIELD: Record<StubIdentityField, PersonStubShadowOutcome> = {
  [STUB_IDENTITY_FIELD.MISSING]: PERSON_STUB_SHADOW_OUTCOME.MISSING,
  [STUB_IDENTITY_FIELD.NAME]: PERSON_STUB_SHADOW_OUTCOME.NAME,
  [STUB_IDENTITY_FIELD.PROFILE_PATH]: PERSON_STUB_SHADOW_OUTCOME.PROFILE_PATH,
};

@Injectable()
export class PersonStubShadowService {
  private readonly logger = new Logger(PersonStubShadowService.name);

  private running = 0;

  constructor(
    @Inject(peopleStubsConfig.KEY)
    private readonly config: ConfigType<typeof peopleStubsConfig>,
    @Inject(TITLE_CREDITS_REPOSITORY)
    private readonly titleCredits: ITitleCreditsRepository,
    @Inject(PERSON_STUB_METRICS_PORT)
    private readonly metrics: IPersonStubMetrics,
    @Inject(PERSON_DOC_SHADOW_RANDOM)
    private readonly random: () => number,
  ) {}

  compareInBackground(stored: Person): void {
    if (!this.isComparable(stored) || this.running >= PERSON_STUB_SHADOW_MAX_RUNNING) {
      return;
    }
    this.running += 1;
    void this.compare(stored).finally(() => {
      this.running -= 1;
    });
  }

  private isComparable(stored: Person): boolean {
    return (
      isPersonStub(stored) && !isUnsavedPerson(stored) && this.random() < this.config.shadowSample
    );
  }

  private async compare(stub: Person): Promise<void> {
    try {
      const field = stubIdentityMismatch(
        stub,
        await this.titleCredits.findCreditedIdentity(stub.tmdbId),
      );
      if (field === null) {
        this.metrics.recordShadow(PERSON_STUB_SHADOW_OUTCOME.MATCH);
        return;
      }
      this.metrics.recordShadow(OUTCOME_BY_FIELD[field]);
      const record = { message: 'people.stub.shadow_mismatch', tmdbId: stub.tmdbId, field };
      if (field === STUB_IDENTITY_FIELD.MISSING) {
        this.logger.debug(record);
        return;
      }
      this.logger.warn(record);
    } catch (error) {
      this.metrics.recordShadow(PERSON_STUB_SHADOW_OUTCOME.FAILED);
      this.logger.warn({
        message: 'people.stub.shadow_failed',
        tmdbId: stub.tmdbId,
        reason: errorMessage(error),
      });
    }
  }
}
