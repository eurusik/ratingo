import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';

import { errorMessage } from '@/common/utils/error.utils';
import peopleStubsConfig from '@/config/people-stubs.config';
import {
  type IPersonJobQueuePort,
  PERSON_JOB_QUEUE_PORT,
} from '@/modules/people/domain/ports/person-job-queue.port';

@Injectable()
export class PersonStubBackfillStarter implements OnApplicationBootstrap {
  private readonly logger = new Logger(PersonStubBackfillStarter.name);

  constructor(
    @Inject(PERSON_JOB_QUEUE_PORT)
    private readonly jobs: IPersonJobQueuePort,
    @Inject(peopleStubsConfig.KEY)
    private readonly config: ConfigType<typeof peopleStubsConfig>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!this.config.backfillOnStart) {
      return;
    }
    try {
      await this.jobs.enqueueStubBackfill();
    } catch (error) {
      this.logger.warn({
        message: 'people.stub_backfill.enqueue_failed',
        reason: errorMessage(error),
      });
    }
  }
}
