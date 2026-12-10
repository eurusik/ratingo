import { Inject, Injectable, Logger } from '@nestjs/common';

import { type ITitleCreditsRefreshStore, MEDIA_CREDITS_REPOSITORY } from '@/modules/catalog/public';
import {
  type ITitleCreditsJobQueuePort,
  TITLE_CREDITS_JOB_QUEUE_PORT,
} from '@/modules/ingestion/domain/ports/title-credits-job-queue.port';
import { TMDB_BACKFILL_RUN_CAP } from '@/modules/ingestion/ingestion.constants';

export interface TitleCreditsBackfillResult {
  titlesQueued: number;
  pendingRefreshes: number;
}

@Injectable()
export class TitleCreditsBackfillPipeline {
  private readonly logger = new Logger(TitleCreditsBackfillPipeline.name);

  constructor(
    @Inject(MEDIA_CREDITS_REPOSITORY)
    private readonly titleCredits: ITitleCreditsRefreshStore,
    @Inject(TITLE_CREDITS_JOB_QUEUE_PORT)
    private readonly jobs: ITitleCreditsJobQueuePort,
  ) {}

  async dispatch(): Promise<TitleCreditsBackfillResult> {
    const pendingRefreshes = await this.jobs.countPendingRefreshes();
    if (pendingRefreshes > 0) {
      this.logger.log({
        message: 'ingestion.title_credits_backfill.skipped',
        reason: 'the previous sweep is still draining',
        pendingRefreshes,
      });
      return { titlesQueued: 0, pendingRefreshes };
    }
    const mediaItemIds = await this.titleCredits.findTitlesWithoutCredits(TMDB_BACKFILL_RUN_CAP);
    await this.jobs.enqueueRefreshes(mediaItemIds);
    this.logger.log({
      message: 'ingestion.title_credits_backfill.queued',
      titlesQueued: mediaItemIds.length,
    });
    return { titlesQueued: mediaItemIds.length, pendingRefreshes };
  }
}
