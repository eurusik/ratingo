import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';

import { errorMessage } from '@/common/utils/error.utils';
import {
  type IPersonJobQueuePort,
  PERSON_JOB_QUEUE_PORT,
} from '@/modules/people/domain/ports/person-job-queue.port';

@Injectable()
export class PersonDocumentBackfillStarter implements OnApplicationBootstrap {
  private readonly logger = new Logger(PersonDocumentBackfillStarter.name);

  constructor(
    @Inject(PERSON_JOB_QUEUE_PORT)
    private readonly jobs: IPersonJobQueuePort,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.jobs.enqueueDocumentBackfill();
    } catch (error) {
      this.logger.warn({
        message: 'people.doc_backfill.enqueue_failed',
        reason: errorMessage(error),
      });
    }
  }
}
