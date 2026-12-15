import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { Queue } from 'bullmq';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { ExternalApiException } from '@/common/exceptions/external-api.exception';
import { formatUtcHourId } from '@/common/utils/date.util';
import {
  BACKFILL_QUEUE_BUSY_JOBS,
  TMDB_CHANGES_MAX_PAGES,
  TMDB_CHANGES_RUN_CAP,
} from '@/modules/ingestion/domain/constants/episode-texts-refresh.constants';
import { twinsForStoredEpisodes } from '@/modules/ingestion/domain/episode-alignment-plan';
import { episodeDetailsUpdates } from '@/modules/ingestion/domain/episode-backfill-plan';
import {
  alignableStoredEpisodes,
  storedSeasonNumbers,
} from '@/modules/ingestion/domain/episode-pair-records';
import {
  changesLookbackStart,
  episodeTextsChangedSince,
  isEpisodeTextsRefreshDue,
  seasonsChangedSince,
  tmdbChangesDate,
} from '@/modules/ingestion/domain/episode-texts-refresh';
import { buildEpisodeTextsRefreshJobId } from '@/modules/ingestion/domain/job-ids';
import {
  EPISODE_DETAILS_BACKFILL_REPOSITORY,
  type IEpisodeDetailsBackfillRepository,
} from '@/modules/ingestion/domain/repositories/episode-details-backfill.repository.interface';
import {
  BACKFILL_QUEUE,
  INGESTION_QUEUE,
  IngestionJob,
} from '@/modules/ingestion/ingestion.constants';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { type RefreshEpisodeTextsJobData } from '@/modules/shared/contracts';
import { TmdbAdapter } from '@/modules/tmdb/public';

import { EpisodeAlignmentService } from '../services/episode-alignment.service';

const PENDING_STATES = ['waiting', 'active', 'delayed', 'prioritized'] as const;
const TRACKED_BATCH_STATES = ['active', 'waiting', 'prioritized'] as const;
const INGESTION_SCAN_LIMIT = 1_000;

interface DispatchTotals {
  pages: number;
  changed: number;
  stored: number;
  queued: number;
}

@Injectable()
export class RefreshEpisodeTextsPipeline {
  private readonly logger = new Logger(RefreshEpisodeTextsPipeline.name);

  constructor(
    @Inject(EPISODE_DETAILS_BACKFILL_REPOSITORY)
    private readonly repository: IEpisodeDetailsBackfillRepository,
    @InjectQueue(BACKFILL_QUEUE)
    private readonly backfillQueue: Queue,
    @InjectQueue(INGESTION_QUEUE)
    private readonly ingestionQueue: Queue,
    private readonly tmdbAdapter: TmdbAdapter,
    private readonly episodeAlignment: EpisodeAlignmentService,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async dispatch(): Promise<void> {
    const busy = await this.busyReason();
    if (busy) {
      this.logger.log({ message: 'TMDB changes run skipped', reason: busy });
      return;
    }

    const now = this.clock.now();
    const totals = await this.queueChangedShows(now);
    this.logger.log({
      message: 'TMDB changes dispatched',
      ...totals,
      hitRunCap: totals.queued >= TMDB_CHANGES_RUN_CAP,
    });
  }

  private async busyReason(): Promise<string | null> {
    const counts = await this.backfillQueue.getJobCounts(...PENDING_STATES);
    const pending = Object.values(counts).reduce((sum, count) => sum + count, 0);
    if (pending >= BACKFILL_QUEUE_BUSY_JOBS) return 'backfill queue busy';

    const jobs = await this.ingestionQueue.getJobs(
      [...TRACKED_BATCH_STATES],
      0,
      INGESTION_SCAN_LIMIT,
    );
    const trackedRunning = jobs.some((job) => job.name === IngestionJob.SYNC_TRACKED_SHOW_BATCH);
    return trackedRunning ? 'tracked shows sync running' : null;
  }

  private async queueChangedShows(now: Date): Promise<DispatchTotals> {
    const startDate = tmdbChangesDate(changesLookbackStart(now));
    const window = formatUtcHourId(now);
    const totals: DispatchTotals = { pages: 0, changed: 0, stored: 0, queued: 0 };
    let totalPages = 1;

    for (let page = 1; page <= Math.min(totalPages, TMDB_CHANGES_MAX_PAGES); page++) {
      if (totals.queued >= TMDB_CHANGES_RUN_CAP) break;
      const result = await this.tmdbAdapter.changesFetcher.getChangedShowIds(startDate, page);
      ({ totalPages } = result);
      totals.pages++;
      totals.changed += result.tmdbIds.length;

      const candidates = await this.repository.findTextsRefreshCandidates(result.tmdbIds);
      totals.stored += candidates.length;
      const due = candidates
        .filter((candidate) => isEpisodeTextsRefreshDue(candidate.episodeTextsSyncedAt, now))
        .slice(0, TMDB_CHANGES_RUN_CAP - totals.queued);
      if (due.length === 0) continue;

      await this.backfillQueue.addBulk(
        due.map(({ showId, tmdbId, episodeTextsSyncedAt }) => ({
          name: IngestionJob.REFRESH_EPISODE_TEXTS_ITEM,
          data: {
            showId,
            tmdbId,
            changedSince: episodeTextsChangedSince(episodeTextsSyncedAt, now).toISOString(),
          } satisfies RefreshEpisodeTextsJobData,
          opts: { jobId: buildEpisodeTextsRefreshJobId(showId, window) },
        })),
      );
      totals.queued += due.length;
    }
    return totals;
  }

  async processItem({ showId, tmdbId, changedSince }: RefreshEpisodeTextsJobData): Promise<void> {
    const now = this.clock.now();
    const since = new Date(changedSince);
    const changes = await this.tmdbAdapter.changesFetcher.getShowSeasonChanges(
      tmdbId,
      tmdbChangesDate(since),
      tmdbChangesDate(now),
    );
    const changedSeasons = seasonsChangedSince(changes, since);
    if (changedSeasons.length === 0) {
      await this.repository.markEpisodeTextsSynced(showId, now);
      return;
    }

    const stored = await this.repository.findEpisodes(showId);
    if (stored.length === 0) {
      await this.repository.markEpisodeTextsSynced(showId, now);
      return;
    }

    const resolved = await this.episodeAlignment.resolve({
      showId,
      tmdbId,
      seasons: storedSeasonNumbers(stored),
      ours: alignableStoredEpisodes(stored),
    });
    const updates = episodeDetailsUpdates(
      stored,
      twinsForStoredEpisodes(stored, resolved.records, resolved.localized),
      now.getTime(),
    );
    const applied = await this.repository.updateEpisodeDetails(updates);
    if (resolved.pending) await this.episodeAlignment.save(showId, resolved.pending);
    const { failedSeasons } = resolved;

    if (failedSeasons.length > 0) {
      throw new ExternalApiException(
        ErrorCode.TMDB_API_ERROR,
        'TMDB seasons request failed during episode texts refresh',
        { tmdbId, failedSeasons },
      );
    }

    await this.repository.markEpisodeTextsSynced(showId, now);
    this.logger.debug({
      message: 'Episode texts refreshed',
      showId,
      changedSeasons,
      planned: updates.length,
      applied,
    });
  }
}
