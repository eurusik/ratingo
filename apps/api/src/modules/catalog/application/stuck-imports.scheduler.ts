import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';

import { type Queue } from 'bullmq';

import schedulerConfig from '@/config/scheduler.config';
import {
  BACKFILL_QUEUE,
  DEFAULT_INGESTION_JOB_OPTIONS,
  IngestionJob,
} from '@/modules/shared/contracts';

import {
  RECOVER_STUCK_IMPORTS_INTERVAL_MS,
  RECOVER_STUCK_IMPORTS_SCHEDULER_ID,
} from '../domain/constants/stuck-imports.constants';

@Injectable()
export class StuckImportsScheduler implements OnModuleInit {
  private readonly logger = new Logger(StuckImportsScheduler.name);

  constructor(
    @InjectQueue(BACKFILL_QUEUE)
    private readonly backfillQueue: Queue,
    @Inject(schedulerConfig.KEY)
    private readonly config: ConfigType<typeof schedulerConfig>,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!this.config.enabled) {
      this.logger.warn(
        'Scheduler DISABLED (SCHEDULER_ENABLED=false): recover-stuck-imports sweeper not registered',
      );
      return;
    }

    const schedulerId = `${this.config.envPrefix}:${RECOVER_STUCK_IMPORTS_SCHEDULER_ID}`;
    try {
      await this.backfillQueue.upsertJobScheduler(
        schedulerId,
        { every: RECOVER_STUCK_IMPORTS_INTERVAL_MS },
        { name: IngestionJob.RECOVER_STUCK_IMPORTS, data: {}, opts: DEFAULT_INGESTION_JOB_OPTIONS },
      );
      this.logger.log(`[${schedulerId}] every ${RECOVER_STUCK_IMPORTS_INTERVAL_MS}ms`);
    } catch (error) {
      this.logger.error(`Failed to register ${schedulerId}: ${(error as Error).message}`);
    }
  }
}
