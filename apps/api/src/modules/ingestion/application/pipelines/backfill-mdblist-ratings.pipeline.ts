import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { type Job, type JobType, Queue } from 'bullmq';

import { type MediaType } from '@/common/enums/media-type.enum';
import { addUtcDays, formatUtcDayId, startOfUtcDay } from '@/common/utils/date.util';
import { buildMdblistRatingsJobId } from '@/modules/ingestion/domain/job-ids';
import {
  hasSupplementalRatings,
  SUPPLEMENTAL_RATINGS_PORT,
  type SupplementalRatingsPort,
} from '@/modules/ingestion/domain/ports/supplemental-ratings.port';
import {
  SUPPLEMENTAL_RATINGS_BACKFILL_REPOSITORY,
  type ISupplementalRatingsBackfillRepository,
  type SupplementalRatingsCandidate,
  type SupplementalRatingsFetchWindow,
} from '@/modules/ingestion/domain/repositories/supplemental-ratings-backfill.repository.interface';
import {
  BACKFILL_MDBLIST_RATINGS_BATCH_SIZE,
  IngestionJob,
  MDBLIST_DAILY_BUDGET,
  MDBLIST_RATINGS_REFRESH_DAYS,
  MDBLIST_RATINGS_SETTLE_DAYS,
  MDBLIST_RECENT_RELEASE_DAYS,
  MDBLIST_RECENT_RELEASE_REFRESH_DAYS,
  RATINGS_BACKFILL_QUEUE,
} from '@/modules/ingestion/ingestion.constants';

const PENDING_JOB_STATES: JobType[] = ['waiting', 'prioritized', 'delayed', 'paused', 'active'];

interface PendingJobsSnapshot {
  jobCount: number;
  mediaItemIds: Set<string>;
}

@Injectable()
export class BackfillMdblistRatingsPipeline {
  private readonly logger = new Logger(BackfillMdblistRatingsPipeline.name);

  constructor(
    @Inject(SUPPLEMENTAL_RATINGS_BACKFILL_REPOSITORY)
    private readonly backfillRepository: ISupplementalRatingsBackfillRepository,
    @InjectQueue(RATINGS_BACKFILL_QUEUE)
    private readonly queue: Queue,
    @Inject(SUPPLEMENTAL_RATINGS_PORT)
    private readonly supplementalRatings: SupplementalRatingsPort,
  ) {}

  async dispatch(): Promise<void> {
    if (!this.supplementalRatings.isConfigured()) {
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

  private fetchWindow(now: Date): SupplementalRatingsFetchWindow {
    return {
      releasedBy: now,
      fetchedBefore: addUtcDays(now, -MDBLIST_RATINGS_REFRESH_DAYS),
      recentReleaseFrom: addUtcDays(startOfUtcDay(now), -MDBLIST_RECENT_RELEASE_DAYS),
      recentReleaseFetchedBefore: addUtcDays(now, -MDBLIST_RECENT_RELEASE_REFRESH_DAYS),
      settlingReleaseFrom: addUtcDays(startOfUtcDay(now), -MDBLIST_RATINGS_SETTLE_DAYS),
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

  private toItemJob(candidate: SupplementalRatingsCandidate, day: string) {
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

  async processItem(data: { mediaItemId: string; tmdbId: number; type: MediaType }): Promise<void> {
    if (!this.supplementalRatings.isConfigured()) {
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

    const ratings = await this.supplementalRatings.getSupplementalRatings(data.tmdbId, data.type);

    const wroteRatings = hasSupplementalRatings(ratings);
    const fetchedAt = new Date();
    await this.backfillRepository.saveFetchResult(data.mediaItemId, {
      fetchedAt,
      ratings,
      ratingsChangedAt: wroteRatings ? fetchedAt : null,
    });

    if (wroteRatings) {
      this.logger.debug(
        `Updated MDBList ratings for tmdbId=${data.tmdbId}: imdb=${ratings.imdbRating} critics=${ratings.rottenTomatoesCritics} audience=${ratings.rottenTomatoesAudience}`,
      );
    } else {
      this.logger.debug(`No ratings from MDBList for tmdbId=${data.tmdbId}; rtFetchedAt stamped`);
    }
  }
}
