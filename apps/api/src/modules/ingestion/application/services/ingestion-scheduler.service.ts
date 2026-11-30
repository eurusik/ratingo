import { isDeepStrictEqual } from 'node:util';

import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, type OnModuleInit, Inject } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';

import { type Queue, type JobSchedulerJson } from 'bullmq';

import schedulerConfig, { type ScheduledJobConfig } from '@/config/scheduler.config';
import { INGESTION_QUEUE } from '@/modules/ingestion/ingestion.constants';

/**
 * Manages automated ingestion jobs using BullMQ Job Schedulers.
 *
 * ## Scaling
 *
 * Set `SCHEDULER_ENABLED=false` on all but one instance to avoid race conditions.
 * Recommended: dedicated scheduler deployment or single instance with flag enabled.
 *
 * ## Job Behavior
 *
 * Uses idempotent diff-based registration:
 * - Adds only missing jobs
 * - Removes only orphaned jobs
 * - Upserts on pattern, timezone, job type or data changes
 *
 * ## Environment Isolation
 *
 * Jobs namespaced by APP_ENV/NODE_ENV (e.g. "prod:scheduled-tracked-shows").
 *
 * ## Missed Jobs
 *
 * BullMQ does NOT backfill. Use manual triggers or external monitoring.
 *
 * ## Configuration
 *
 * - SCHEDULER_ENABLED: Master switch (default: true)
 * - SCHEDULER_TIMEZONE: Timezone (default: UTC)
 * - SCHEDULER_INGESTION_{JOB_NAME}_{ENABLED|PATTERN}: Per-job overrides
 */
@Injectable()
export class IngestionSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(IngestionSchedulerService.name);
  private readonly envPrefix: string;

  constructor(
    @InjectQueue(INGESTION_QUEUE)
    private readonly ingestionQueue: Queue,
    @Inject(schedulerConfig.KEY)
    private readonly config: ConfigType<typeof schedulerConfig>,
  ) {
    this.envPrefix = this.config.envPrefix;
  }

  /**
   * Sets up job schedulers on module initialization.
   */
  async onModuleInit(): Promise<void> {
    await this.setupJobSchedulers();
  }

  /**
   * Gets job schedulers for current environment.
   *
   * @returns {Promise<JobSchedulerJson[]>} Schedulers filtered by env prefix
   */
  async getJobSchedulers(): Promise<JobSchedulerJson[]> {
    const allSchedulers = await this.ingestionQueue.getJobSchedulers();
    return allSchedulers.filter((s) => this.isOurScheduler(s));
  }

  /**
   * Removes all job schedulers for current environment.
   *
   * Use with caution - typically only for manual intervention.
   */
  async removeAllJobSchedulers(): Promise<void> {
    const schedulers = await this.getJobSchedulers();
    for (const scheduler of schedulers) {
      await this.ingestionQueue.removeJobScheduler(scheduler.key);
    }
    this.logger.log(`Removed ${schedulers.length} job schedulers [env=${this.envPrefix}]`);
  }

  /**
   * Returns namespaced scheduler ID.
   *
   * @param {string} jobId - Original job ID
   * @returns {string} Namespaced ID (e.g. "prod:scheduled-tracked-shows")
   */
  private namespacedSchedulerId(jobId: string): string {
    return `${this.envPrefix}:${jobId}`;
  }

  /**
   * Checks if scheduler belongs to current environment.
   *
   * @param {JobSchedulerJson} scheduler - Scheduler to check
   * @returns {boolean} True if scheduler key starts with env prefix
   */
  private isOurScheduler(scheduler: JobSchedulerJson): boolean {
    return scheduler.key.startsWith(`${this.envPrefix}:`);
  }

  /**
   * Performs idempotent diff-based setup of job schedulers.
   *
   * 1. Reads current schedulers from Redis
   * 2. Computes desired state from config
   * 3. Upserts desired schedulers
   * 4. Removes orphaned schedulers
   */
  private async setupJobSchedulers(): Promise<void> {
    if (!this.config.enabled) {
      this.logger.warn(
        'Scheduler DISABLED (SCHEDULER_ENABLED=false). ' +
          'No jobs will be registered or removed by this instance.',
      );
      return;
    }

    this.logger.log(`Setting up job schedulers [env=${this.envPrefix}]...`);

    try {
      const { jobs, timezone } = this.config;

      const desiredSchedulers = new Map<string, ScheduledJobConfig>();
      for (const job of jobs) {
        if (job.enabled) {
          desiredSchedulers.set(this.namespacedSchedulerId(job.jobId), job);
        }
      }

      const allExisting = await this.ingestionQueue.getJobSchedulers();
      const existingByKey = new Map<string, JobSchedulerJson>();
      for (const scheduler of allExisting) {
        if (this.isOurScheduler(scheduler)) {
          existingByKey.set(scheduler.key, scheduler);
        }
      }

      let added = 0;
      let updated = 0;
      let removed = 0;
      let unchanged = 0;

      // Remove orphaned schedulers
      for (const [existingKey] of existingByKey) {
        if (!desiredSchedulers.has(existingKey)) {
          await this.ingestionQueue.removeJobScheduler(existingKey);
          this.logger.log(`[orphan] Removed: ${existingKey}`);
          removed++;
        }
      }

      // Upsert desired schedulers
      for (const [schedulerId, jobConfig] of desiredSchedulers) {
        const existing = existingByKey.get(schedulerId);
        const result = await this.syncScheduler(schedulerId, jobConfig, existing, timezone);

        if (result === 'added') added++;
        else if (result === 'updated') updated++;
        else unchanged++;
      }

      const disabledJobs = jobs.filter((job) => !job.enabled);
      for (const job of disabledJobs) {
        this.logger.log({
          message: 'scheduler.job.disabled',
          job: job.name,
          reason: job.disabledReason,
        });
      }

      this.logger.log(
        `Job schedulers sync complete: ${added} added, ${updated} updated, ` +
          `${removed} removed, ${unchanged} unchanged, ${disabledJobs.length} disabled`,
      );
    } catch (error) {
      this.logger.error(`Failed to setup job schedulers: ${String(error)}`);
    }
  }

  /**
   * Syncs a single scheduler - adds, updates, or leaves unchanged.
   *
   * @returns 'added' | 'updated' | 'unchanged'
   */
  private async syncScheduler(
    schedulerId: string,
    jobConfig: ScheduledJobConfig,
    existing: JobSchedulerJson | undefined,
    timezone: string,
  ): Promise<'added' | 'updated' | 'unchanged'> {
    if (!existing) {
      await this.upsertJobScheduler(schedulerId, jobConfig, timezone);
      this.logger.log(`[${jobConfig.name}] Added: ${jobConfig.pattern} ${timezone}`);
      return 'added';
    }

    const changes = this.describeSchedulerChanges(existing, jobConfig, timezone);
    if (changes.length > 0) {
      this.logger.log(`[${jobConfig.name}] Updated: ${changes.join(', ')}`);
      await this.upsertJobScheduler(schedulerId, jobConfig, timezone);
      return 'updated';
    }

    this.logger.debug(`[${jobConfig.name}] Unchanged: ${jobConfig.pattern}`);
    return 'unchanged';
  }

  private describeSchedulerChanges(
    existing: JobSchedulerJson<unknown>,
    jobConfig: ScheduledJobConfig,
    timezone: string,
  ): string[] {
    const changes: string[] = [];
    if (existing.pattern !== jobConfig.pattern)
      changes.push(`pattern: "${existing.pattern}" → "${jobConfig.pattern}"`);
    if (existing.tz !== timezone) changes.push(`tz: "${existing.tz ?? 'none'}" → "${timezone}"`);
    if (existing.name !== jobConfig.jobType)
      changes.push(`name: "${existing.name}" → "${jobConfig.jobType}"`);

    const existingData = existing.template?.data ?? {};
    const desiredData = this.schedulerData(jobConfig);
    if (!isDeepStrictEqual(existingData, desiredData))
      changes.push(`data: ${JSON.stringify(existingData)} → ${JSON.stringify(desiredData)}`);

    return changes;
  }

  private schedulerData(jobConfig: ScheduledJobConfig): Record<string, unknown> {
    return jobConfig.data ?? {};
  }

  /**
   * Upserts a job scheduler.
   *
   * @param {string} schedulerId - Namespaced scheduler ID
   * @param {ScheduledJobConfig} job - Job configuration
   * @param {string} timezone - Timezone for cron pattern
   */
  private async upsertJobScheduler(
    schedulerId: string,
    job: ScheduledJobConfig,
    timezone: string,
  ): Promise<void> {
    await this.ingestionQueue.upsertJobScheduler(
      schedulerId,
      { pattern: job.pattern, tz: timezone },
      {
        name: job.jobType,
        data: this.schedulerData(job),
        opts: { removeOnComplete: 100, removeOnFail: 50 },
      },
    );
  }
}
