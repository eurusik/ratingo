import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { Queue } from 'bullmq';

import { MediaType } from '@/common/enums/media-type.enum';
import { chunksOf } from '@/common/utils/array.utils';
import { addUtcDays, formatUtcDayId } from '@/common/utils/date.util';
import {
  type ITitleStillsStore,
  type StillsOwner,
  TITLE_STILLS_REPOSITORY,
} from '@/modules/catalog/public';
import { ShowStillsService } from '@/modules/ingestion/application/services/show-stills.service';
import {
  TITLE_STILLS_ENQUEUE_CHUNK_SIZE,
  TITLE_STILLS_JOB_PRIORITY,
  TITLE_STILLS_REFRESH_DAYS,
} from '@/modules/ingestion/domain/constants/title-stills.constants';
import { buildTitleStillsBackfillJobId } from '@/modules/ingestion/domain/job-ids';
import { TMDB_BACKFILL_RUN_CAP } from '@/modules/ingestion/ingestion.constants';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import {
  BACKFILL_QUEUE,
  type BackfillTitleStillsJobData,
  IngestionJob,
} from '@/modules/shared/contracts';
import { TmdbAdapter } from '@/modules/tmdb/public';

@Injectable()
export class TitleStillsBackfillPipeline {
  private readonly logger = new Logger(TitleStillsBackfillPipeline.name);

  constructor(
    @Inject(TITLE_STILLS_REPOSITORY)
    private readonly titleStills: ITitleStillsStore,
    @InjectQueue(BACKFILL_QUEUE)
    private readonly queue: Queue,
    private readonly tmdbAdapter: TmdbAdapter,
    private readonly showStills: ShowStillsService,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async dispatch(): Promise<void> {
    const now = this.clock.now();
    const titles = await this.titleStills.findTitlesToCheck(
      addUtcDays(now, -TITLE_STILLS_REFRESH_DAYS),
      TMDB_BACKFILL_RUN_CAP,
    );
    const day = formatUtcDayId(now);
    for (const chunk of chunksOf(titles, TITLE_STILLS_ENQUEUE_CHUNK_SIZE)) {
      await this.queue.addBulk(chunk.map((title) => toBackfillJob(title, day)));
    }
    this.logger.log({
      message: 'ingestion.title_stills_backfill.queued',
      titlesQueued: titles.length,
      hitRunCap: titles.length >= TMDB_BACKFILL_RUN_CAP,
    });
  }

  async processItem(title: BackfillTitleStillsJobData): Promise<void> {
    const stills =
      title.type === MediaType.MOVIE
        ? await this.tmdbAdapter.images.getMovieStills(title.tmdbId)
        : await this.showStills.fetch(title.tmdbId);
    await this.titleStills.save(title, stills, this.clock.now());
  }
}

function toBackfillJob({ mediaItemId, tmdbId, type }: StillsOwner, day: string) {
  return {
    name: IngestionJob.BACKFILL_TITLE_STILLS_ITEM,
    data: { mediaItemId, tmdbId, type } satisfies BackfillTitleStillsJobData,
    opts: {
      jobId: buildTitleStillsBackfillJobId(type, tmdbId, day),
      priority: TITLE_STILLS_JOB_PRIORITY,
    },
  };
}
