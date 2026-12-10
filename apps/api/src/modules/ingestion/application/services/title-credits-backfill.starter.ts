import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';

import { errorMessage } from '@/common/utils/error.utils';
import {
  type ITitleCreditsJobQueuePort,
  TITLE_CREDITS_JOB_QUEUE_PORT,
} from '@/modules/ingestion/domain/ports/title-credits-job-queue.port';

@Injectable()
export class TitleCreditsBackfillStarter implements OnApplicationBootstrap {
  private readonly logger = new Logger(TitleCreditsBackfillStarter.name);

  constructor(
    @Inject(TITLE_CREDITS_JOB_QUEUE_PORT)
    private readonly jobs: ITitleCreditsJobQueuePort,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.jobs.scheduleBackfill();
    } catch (error) {
      this.logger.warn({
        message: 'ingestion.title_credits_backfill.schedule_failed',
        reason: errorMessage(error),
      });
    }
  }
}
