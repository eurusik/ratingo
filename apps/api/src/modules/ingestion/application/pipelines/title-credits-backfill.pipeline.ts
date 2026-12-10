import { Inject, Injectable, Logger } from '@nestjs/common';

import {
  type ITitleCreditsJobQueuePort,
  TITLE_CREDITS_JOB_QUEUE_PORT,
} from '@/modules/ingestion/domain/ports/title-credits-job-queue.port';
import {
  type ITitleCreditsRefreshRepository,
  TITLE_CREDITS_REFRESH_REPOSITORY,
} from '@/modules/ingestion/domain/repositories/title-credits-refresh.repository.interface';

export interface TitleCreditsBackfillResult {
  titlesQueued: number;
}

@Injectable()
export class TitleCreditsBackfillPipeline {
  private readonly logger = new Logger(TitleCreditsBackfillPipeline.name);

  constructor(
    @Inject(TITLE_CREDITS_REFRESH_REPOSITORY)
    private readonly titles: ITitleCreditsRefreshRepository,
    @Inject(TITLE_CREDITS_JOB_QUEUE_PORT)
    private readonly jobs: ITitleCreditsJobQueuePort,
  ) {}

  async dispatch(): Promise<TitleCreditsBackfillResult> {
    const mediaItemIds = await this.titles.findTitlesWithoutCredits();
    await this.jobs.enqueueBackfillRefreshes(mediaItemIds);
    this.logger.log({
      message: 'ingestion.title_credits_backfill.queued',
      titlesQueued: mediaItemIds.length,
    });
    return { titlesQueued: mediaItemIds.length };
  }
}
