import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';

import { type Queue } from 'bullmq';

import schedulerConfig, { type ScheduledJobConfig } from '@/config/scheduler.config';
import { MEDIA_REPOSITORY, type IMediaRepository } from '@/modules/catalog/public';
import {
  CATALOG_POLICY_EVALUATOR,
  type ICatalogPolicyEvaluator,
} from '@/modules/catalog-policy/public';
import {
  FIRST_RUN_FLAGS_DELAY_MS,
  FIRST_RUN_JOB_ID_PREFIX,
  FIRST_RUN_TRENDING_PAGES,
  INGESTION_QUEUE,
} from '@/modules/ingestion/ingestion.constants';

const SKIPPED = 'catalog.first_run.skipped';

export const FIRST_RUN_SKIP_REASON = {
  SCHEDULER_OFF: 'scheduler is disabled',
  CATALOG_NOT_EMPTY: 'catalog already has titles',
  NO_ACTIVE_POLICY: 'no active catalog policy',
} as const;

interface FirstRunJob {
  scheduledJob: string;
  data?: Record<string, unknown>;
  delay?: number;
}

const FIRST_RUN_PLAN: readonly FirstRunJob[] = [
  { scheduledJob: 'trending', data: { pages: FIRST_RUN_TRENDING_PAGES, syncStats: false } },
  { scheduledJob: 'nowPlaying' },
  { scheduledJob: 'newReleases' },
  { scheduledJob: 'upcomingMovies' },
  { scheduledJob: 'nowPlayingFlags', delay: FIRST_RUN_FLAGS_DELAY_MS },
];

@Injectable()
export class FirstRunSeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(FirstRunSeedService.name);

  constructor(
    @InjectQueue(INGESTION_QUEUE)
    private readonly ingestionQueue: Queue,
    @Inject(schedulerConfig.KEY)
    private readonly config: ConfigType<typeof schedulerConfig>,
    @Inject(MEDIA_REPOSITORY)
    private readonly mediaRepository: IMediaRepository,
    @Inject(CATALOG_POLICY_EVALUATOR)
    private readonly policyEvaluator: ICatalogPolicyEvaluator,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.seedEmptyCatalog();
    } catch (error) {
      this.logger.error({
        message: 'catalog.first_run.failed',
        error_message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async seedEmptyCatalog(): Promise<void> {
    if (!this.config.enabled) {
      this.logger.log({ message: SKIPPED, reason: FIRST_RUN_SKIP_REASON.SCHEDULER_OFF });
      return;
    }
    if (await this.mediaRepository.hasAnyMedia()) {
      this.logger.log({ message: SKIPPED, reason: FIRST_RUN_SKIP_REASON.CATALOG_NOT_EMPTY });
      return;
    }
    if (!(await this.policyEvaluator.hasActivePolicy())) {
      this.logger.warn({ message: SKIPPED, reason: FIRST_RUN_SKIP_REASON.NO_ACTIVE_POLICY });
      return;
    }

    const jobs = this.plannedJobs();
    await this.ingestionQueue.addBulk(
      jobs.map(({ job, plan }) => ({
        name: job.jobType,
        data: { ...job.data, ...plan.data },
        opts: {
          jobId: `${FIRST_RUN_JOB_ID_PREFIX}${job.name}`,
          ...(plan.delay !== undefined && { delay: plan.delay }),
        },
      })),
    );

    this.logger.log({
      message: 'catalog.first_run.seeded',
      jobs: jobs.map(({ job }) => job.name),
    });
  }

  private plannedJobs(): Array<{ job: ScheduledJobConfig; plan: FirstRunJob }> {
    const enabledJobs = new Map(
      this.config.jobs.filter((job) => job.enabled).map((job) => [job.name, job]),
    );
    return FIRST_RUN_PLAN.flatMap((plan) => {
      const job = enabledJobs.get(plan.scheduledJob);
      return job ? [{ job, plan }] : [];
    });
  }
}
