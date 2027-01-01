import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';

import { type Job } from 'bullmq';

import { type MediaType } from '@/common/enums/media-type.enum';
import { WithJobLogContext } from '@/common/logging/with-job-log-context.decorator';
import { toError } from '@/common/utils/error.utils';
import { WORKER_CONFIG } from '@/config/queue.config';
import { type IStuckImportsSweep, STUCK_IMPORTS_SWEEP } from '@/modules/catalog/public';
import { BACKFILL_QUEUE, IngestionJob } from '@/modules/ingestion/ingestion.constants';
import {
  type PersonDocBackfillJobData,
  PersonDocumentBackfillService,
  PersonStubService,
  PersonSyncService,
} from '@/modules/people/public';
import { PERSON_FETCH_MODE } from '@/modules/shared/contracts';
import {
  type ILinkPendingImportsSweep,
  LINK_PENDING_IMPORTS_SWEEP,
  ResolveImportDispatcherPipeline,
  ResolveImportItemPipeline,
} from '@/modules/user-media/public';

import { BackfillAltTitlesPipeline } from '../pipelines/backfill-alt-titles.pipeline';
import { BackfillEpisodeDetailsPipeline } from '../pipelines/backfill-episode-details.pipeline';
import { BackfillImdbPipeline } from '../pipelines/backfill-imdb.pipeline';
import { RefreshEpisodeTextsPipeline } from '../pipelines/refresh-episode-texts.pipeline';
import { TitleStillsBackfillPipeline } from '../pipelines/title-stills-backfill.pipeline';

/**
 * High-throughput worker for backfill item jobs (TMDB-only, no Trakt).
 *
 * Separated from SyncWorker so backfill jobs bypass the Trakt rate limiter.
 * Concurrency: 15 jobs in parallel — TMDB allows ~40 req/s, each job makes 1 call.
 *
 * Also handles import resolution jobs (RESOLVE_IMPORT_DISPATCHER, RESOLVE_IMPORT_ITEM)
 * which use TMDB-only endpoints and benefit from the same high-throughput configuration,
 * and the LINK_PENDING_IMPORTS sweeper (DB only).
 */
@Processor(BACKFILL_QUEUE, {
  concurrency: 15,
  lockDuration: WORKER_CONFIG.backfill.lockDuration,
  limiter: WORKER_CONFIG.backfill.limiter,
})
export class BackfillWorker extends WorkerHost {
  private readonly logger = new Logger(BackfillWorker.name);

  constructor(
    private readonly backfillAltTitlesPipeline: BackfillAltTitlesPipeline,
    private readonly backfillEpisodeDetailsPipeline: BackfillEpisodeDetailsPipeline,
    private readonly backfillImdbPipeline: BackfillImdbPipeline,
    private readonly refreshEpisodeTextsPipeline: RefreshEpisodeTextsPipeline,
    private readonly titleStillsBackfillPipeline: TitleStillsBackfillPipeline,
    private readonly resolveImportDispatcherPipeline: ResolveImportDispatcherPipeline,
    private readonly resolveImportItemPipeline: ResolveImportItemPipeline,
    @Inject(LINK_PENDING_IMPORTS_SWEEP)
    private readonly linkPendingImportsSweep: ILinkPendingImportsSweep,
    @Inject(STUCK_IMPORTS_SWEEP)
    private readonly stuckImportsSweep: IStuckImportsSweep,
    private readonly personSync: PersonSyncService,
    private readonly personStubs: PersonStubService,
    private readonly personDocBackfill: PersonDocumentBackfillService,
  ) {
    super();
  }

  @WithJobLogContext(BACKFILL_QUEUE)
  async process(
    job: Job<{
      tmdbId?: number;
      type?: MediaType;
      mediaItemId?: string;
      title?: string;
      originalTitle?: string | null;
      batchId?: string;
      pendingItemId?: string;
      showId?: string;
      changedSince?: string;
      afterPersonId?: string;
    }>,
  ): Promise<unknown> {
    this.logger.debug(`[job:${job.id}] Processing ${job.name}`);
    try {
      switch (job.name) {
        case IngestionJob.BACKFILL_ALT_TITLES_ITEM:
          await this.backfillAltTitlesPipeline.processItem({
            mediaItemId: job.data.mediaItemId!,
            tmdbId: job.data.tmdbId!,
            type: job.data.type!,
            title: job.data.title!,
            originalTitle: job.data.originalTitle ?? null,
          });
          break;

        case IngestionJob.BACKFILL_EPISODE_DETAILS_ITEM:
          await this.backfillEpisodeDetailsPipeline.processItem({
            showId: job.data.showId!,
            tmdbId: job.data.tmdbId!,
          });
          break;

        case IngestionJob.REFRESH_EPISODE_TEXTS_ITEM:
          await this.refreshEpisodeTextsPipeline.processItem({
            showId: job.data.showId!,
            tmdbId: job.data.tmdbId!,
            changedSince: job.data.changedSince!,
          });
          break;

        case IngestionJob.BACKFILL_TITLE_STILLS_ITEM:
          await this.titleStillsBackfillPipeline.processItem({
            mediaItemId: job.data.mediaItemId!,
            tmdbId: job.data.tmdbId!,
            type: job.data.type!,
          });
          break;

        case IngestionJob.BACKFILL_IMDB_ITEM:
          await this.backfillImdbPipeline.processItem(job.data.tmdbId!, job.id ?? 'unknown');
          break;

        case IngestionJob.RESOLVE_IMPORT_DISPATCHER:
          await this.resolveImportDispatcherPipeline.execute({ batchId: job.data.batchId! });
          break;

        case IngestionJob.RESOLVE_IMPORT_ITEM:
          await this.resolveImportItemPipeline.execute({
            pendingItemId: job.data.pendingItemId!,
            batchId: job.data.batchId!,
          });
          break;

        case IngestionJob.LINK_PENDING_IMPORTS:
          await this.linkPendingImportsSweep.execute();
          break;

        case IngestionJob.RECOVER_STUCK_IMPORTS:
          return await this.stuckImportsSweep.execute();

        case IngestionJob.SYNC_PERSON:
          await this.personSync.syncPerson(job.data.tmdbId!, PERSON_FETCH_MODE.BACKGROUND);
          break;

        case IngestionJob.BACKFILL_PERSON_STUBS:
          return await this.personStubs.backfillFromCatalog();

        case IngestionJob.BACKFILL_PERSON_DOCS:
          return await this.personDocBackfill.backfill({
            afterPersonId: job.data.afterPersonId ?? null,
            saveCursor: (afterPersonId) =>
              job.updateData({ ...job.data, afterPersonId } satisfies PersonDocBackfillJobData),
          });

        default:
          this.logger.warn({
            message: 'Unknown backfill job type',
            jobId: job.id,
            jobName: job.name,
          });
      }
      return null;
    } catch (error) {
      const err = toError(error);
      this.logger.error(`[job:${job.id}] Failed: ${err.message}`, err.stack);
      throw error;
    }
  }
}
