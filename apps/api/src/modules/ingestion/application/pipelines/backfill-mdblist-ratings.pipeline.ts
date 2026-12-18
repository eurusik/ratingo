import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { type Job, type JobType, Queue } from 'bullmq';

import { type MediaType } from '@/common/enums/media-type.enum';
import { addUtcDays, formatUtcDayId, startOfUtcDay } from '@/common/utils/date.util';
import { buildMdblistRatingsJobId } from '@/modules/ingestion/domain/job-ids';
import {
  hasRottenTomatoesRatings,
  ROTTEN_TOMATOES_RATINGS_PORT,
  type RottenTomatoesRatingsPort,
} from '@/modules/ingestion/domain/ports/rotten-tomatoes-ratings.port';
import {
  ROTTEN_TOMATOES_BACKFILL_REPOSITORY,
  type IRottenTomatoesBackfillRepository,
  type RottenTomatoesBackfillCandidate,
  type RottenTomatoesFetchWindow,
} from '@/modules/ingestion/domain/repositories/rotten-tomatoes-backfill.repository.interface';
import {
  BACKFILL_MDBLIST_RATINGS_BATCH_SIZE,
  IngestionJob,
  MDBLIST_DAILY_BUDGET,
  MDBLIST_RATINGS_REFRESH_DAYS,
  MDBLIST_RECENT_RELEASE_DAYS,
  MDBLIST_RECENT_RELEASE_REFRESH_DAYS,
  RATINGS_BACKFILL_QUEUE,
} from '@/modules/ingestion/ingestion.constants';

const PENDING_JOB_STATES: JobType[] = ['waiting', 'prioritized', 'delayed', 'paused', 'active'];

interface PendingJobsSnapshot {
  jobCount: number;
  mediaItemIds: Set<string>;
}

/**
 * Pipeline for backfilling Rotten Tomatoes ratings from MDBList.
 *
 * Complements OMDb, which frequently omits RT values (especially for
 * HBO/serial content). MDBList mirrors the public Rotten Tomatoes pages
 * directly and has substantially better coverage.
 *
 * Flow:
 *  1. Dispatcher (runs on ingestion queue, once per day) scans media_items
 *     for rows with a TMDB id but no Rotten Tomatoes critics score and
 *     queues per-item jobs on the ratings-backfill queue.
 *  2. Item worker (runs on ratings-backfill queue, strictly rate-limited
 *     to 40/hour) calls MDBList and writes the two RT fields directly.
 *
 * Writes bypass the full persistence mapper — this is a targeted rating
 * update, not a full media re-sync. `updatedAt` is bumped only when rating
 * data changed, so cache invalidation keyed on it is not flooded by every
 * rtFetchedAt stamp.
 */
@Injectable()
export class BackfillMdblistRatingsPipeline {
  private readonly logger = new Logger(BackfillMdblistRatingsPipeline.name);

  constructor(
    @Inject(ROTTEN_TOMATOES_BACKFILL_REPOSITORY)
    private readonly backfillRepository: IRottenTomatoesBackfillRepository,
    @InjectQueue(RATINGS_BACKFILL_QUEUE)
    private readonly queue: Queue,
    @Inject(ROTTEN_TOMATOES_RATINGS_PORT)
    private readonly rottenTomatoesRatings: RottenTomatoesRatingsPort,
  ) {}

  /**
   * Dispatcher: finds items missing RT data and queues MDBList item jobs.
   *
   * Candidates have a TMDB id, at least one missing RT score and no fetch
   * within the refresh window.
   *
   * The `rtFetchedAt` check is critical for free-tier cadence: without it,
   * items that MDBList legitimately has no RT data for would be re-polled
   * on every dispatcher run and silently burn the 1000/day quota. After a
   * fetch attempt (success or empty) we stamp `rtFetchedAt` and skip the
   * row for {@link MDBLIST_RATINGS_REFRESH_DAYS} days. A title released in
   * the last {@link MDBLIST_RECENT_RELEASE_DAYS} days is retried every
   * {@link MDBLIST_RECENT_RELEASE_REFRESH_DAYS} days instead, because its
   * scores appear only after the premiere.
   */
  async dispatch(): Promise<void> {
    if (!this.rottenTomatoesRatings.isConfigured()) {
      this.logger.warn(
        'MDBList ratings backfill dispatcher skipped: MDBLIST_API_KEY is not configured',
      );
      return;
    }

    this.logger.log('Starting MDBList ratings backfill dispatcher...');

    const window = this.fetchWindow(new Date());
    const day = formatUtcDayId();
    const pending = await this.getPendingJobs();
    let remainingBudget = MDBLIST_DAILY_BUDGET - pending.jobCount;
    let newlyQueued = 0;
    let cursor: string | undefined;

    while (remainingBudget > 0) {
      const candidates = await this.backfillRepository.findCandidates({
        ...window,
        cursor,
        limit: BACKFILL_MDBLIST_RATINGS_BATCH_SIZE,
      });
      if (candidates.length === 0) break;

      const jobs = candidates
        .filter((candidate) => candidate.tmdbId !== null && !pending.mediaItemIds.has(candidate.id))
        .slice(0, remainingBudget)
        .map((candidate) => this.toItemJob(candidate, day));

      if (jobs.length > 0) {
        await this.queue.addBulk(jobs);
        newlyQueued += jobs.length;
        remainingBudget -= jobs.length;
      }

      cursor = candidates[candidates.length - 1].id;
      this.logger.debug(`Queued ${jobs.length} MDBList jobs (new total: ${newlyQueued})`);
    }

    this.logDispatchSummary(pending.jobCount, newlyQueued, remainingBudget);
  }

  private fetchWindow(now: Date): RottenTomatoesFetchWindow {
    return {
      releasedBy: now,
      fetchedBefore: addUtcDays(now, -MDBLIST_RATINGS_REFRESH_DAYS),
      recentReleaseFrom: addUtcDays(startOfUtcDay(now), -MDBLIST_RECENT_RELEASE_DAYS),
      recentReleaseFetchedBefore: addUtcDays(now, -MDBLIST_RECENT_RELEASE_REFRESH_DAYS),
    };
  }

  private async getPendingJobs(): Promise<PendingJobsSnapshot> {
    const jobs: Array<Job | undefined> = await this.queue.getJobs(PENDING_JOB_STATES);
    const mediaItemIds = new Set<string>();
    let jobCount = 0;
    for (const job of jobs) {
      if (!job) continue;
      jobCount += 1;
      const mediaItemId = (job.data as { mediaItemId?: unknown } | undefined)?.mediaItemId;
      if (typeof mediaItemId === 'string') mediaItemIds.add(mediaItemId);
    }
    return { jobCount, mediaItemIds };
  }

  private toItemJob(candidate: RottenTomatoesBackfillCandidate, day: string) {
    return {
      name: IngestionJob.BACKFILL_MDBLIST_RATINGS_ITEM,
      data: {
        mediaItemId: candidate.id,
        tmdbId: candidate.tmdbId,
        type: candidate.type,
      },
      opts: { jobId: buildMdblistRatingsJobId(candidate.id, day) },
    };
  }

  private logDispatchSummary(
    alreadyQueued: number,
    newlyQueued: number,
    remainingBudget: number,
  ): void {
    const summary = `alreadyQueued=${alreadyQueued} newlyQueued=${newlyQueued} budget=${MDBLIST_DAILY_BUDGET}`;
    if (remainingBudget <= 0) {
      this.logger.log(
        `MDBList ratings backfill dispatcher reached daily budget (${summary}). Remaining work will be picked up on next run.`,
      );
    } else {
      this.logger.log(`MDBList ratings backfill dispatcher complete (${summary})`);
    }
  }

  /**
   * Item job: fetches RT ratings from MDBList and saves them with the fetch stamp.
   *
   * Stamps `rtFetchedAt` only after a successful fetch or a genuine not-found
   * (adapter returns null fields for 404 / no RT entries), so the dispatcher
   * skips this row for the next refresh window and does not endlessly re-poll
   * titles MDBList has no coverage for.
   *
   * Any other failure (401, 429, 5xx, network) is thrown by the adapter and
   * propagates out of this method WITHOUT stamping, so BullMQ retries the job
   * and the row stays eligible instead of being locked out for the refresh
   * window with zero data. If the API key is missing nothing is stamped.
   *
   * Before fetching, re-checks that the row is still due under the same
   * window the dispatcher uses. A duplicate job (admin force=true, BullMQ
   * retries, worker restarts) would otherwise burn a quota unit.
   */
  async processItem(data: { mediaItemId: string; tmdbId: number; type: MediaType }): Promise<void> {
    if (!this.rottenTomatoesRatings.isConfigured()) {
      this.logger.warn(
        `MDBList item skipped for tmdbId=${data.tmdbId}: MDBLIST_API_KEY is not configured`,
      );
      return;
    }

    const window = this.fetchWindow(new Date());
    if (!(await this.backfillRepository.isFetchDue(data.mediaItemId, window))) {
      this.logger.debug(
        `Skipping tmdbId=${data.tmdbId}: MDBList fetch is not due (quota preserved)`,
      );
      return;
    }

    const ratings = await this.rottenTomatoesRatings.getRottenTomatoesRatings(
      data.tmdbId,
      data.type,
    );

    const wroteRatings = hasRottenTomatoesRatings(ratings);
    const fetchedAt = new Date();
    await this.backfillRepository.saveFetchResult(data.mediaItemId, {
      fetchedAt,
      ratings,
      ratingsChangedAt: wroteRatings ? fetchedAt : null,
    });

    if (wroteRatings) {
      this.logger.debug(
        `Updated RT for tmdbId=${data.tmdbId}: critics=${ratings.rottenTomatoesCritics} audience=${ratings.rottenTomatoesAudience}`,
      );
    } else {
      this.logger.debug(`No RT data from MDBList for tmdbId=${data.tmdbId}; rtFetchedAt stamped`);
    }
  }
}
