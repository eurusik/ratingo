import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { Queue } from 'bullmq';

import { formatUtcDayId } from '@/common/utils/date.util';
import { buildEnglishTitleBackfillJobId } from '@/modules/ingestion/domain/job-ids';
import {
  ENGLISH_TITLES_REPOSITORY,
  type IEnglishTitlesRepository,
} from '@/modules/ingestion/domain/repositories/english-titles.repository.interface';
import {
  BACKFILL_ENGLISH_TITLES_BATCH_SIZE,
  BACKFILL_ENGLISH_TITLES_JOB_PRIORITY,
  INGESTION_QUEUE,
  IngestionJob,
} from '@/modules/ingestion/ingestion.constants';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { type BackfillEnglishTitleJobData } from '@/modules/shared/contracts';
import { TmdbAdapter } from '@/modules/tmdb/public';

@Injectable()
export class BackfillEnglishTitlesPipeline {
  private readonly logger = new Logger(BackfillEnglishTitlesPipeline.name);

  constructor(
    @Inject(ENGLISH_TITLES_REPOSITORY)
    private readonly repository: IEnglishTitlesRepository,
    @InjectQueue(INGESTION_QUEUE)
    private readonly queue: Queue,
    private readonly tmdbAdapter: TmdbAdapter,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async dispatch(): Promise<void> {
    const day = formatUtcDayId(this.clock.now());
    let cursor: string | undefined;
    let queued = 0;

    for (;;) {
      const rows = await this.repository.findCandidates({
        cursor,
        limit: BACKFILL_ENGLISH_TITLES_BATCH_SIZE,
      });
      if (rows.length === 0) break;

      await this.queue.addBulk(
        rows.map(({ mediaItemId, tmdbId, type }) => ({
          name: IngestionJob.BACKFILL_ENGLISH_TITLES_ITEM,
          data: { mediaItemId, tmdbId, type } satisfies BackfillEnglishTitleJobData,
          opts: {
            jobId: buildEnglishTitleBackfillJobId(type, tmdbId, day),
            priority: BACKFILL_ENGLISH_TITLES_JOB_PRIORITY,
          },
        })),
      );
      queued += rows.length;
      cursor = rows[rows.length - 1].mediaItemId;
    }

    this.logger.log({ message: 'English titles backfill dispatched', queued });
  }

  async processItem(title: BackfillEnglishTitleJobData): Promise<void> {
    const { mediaItemId, tmdbId, type } = title;
    const englishTitle = await this.tmdbAdapter.translations.getEnglishTitle(tmdbId, type);
    await this.repository.saveEnglishTitle(title, englishTitle, this.clock.now());
    this.logger.debug({
      message: 'English title backfilled',
      mediaItemId,
      found: englishTitle !== null,
    });
  }
}
