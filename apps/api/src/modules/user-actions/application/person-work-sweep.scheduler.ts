import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';

import { type Queue } from 'bullmq';

import { errorMessage } from '@/common/utils/error.utils';
import schedulerConfig from '@/config/scheduler.config';

import {
  PERSON_WORK_SWEEP_PATTERN,
  PERSON_WORK_SWEEP_SCHEDULER_ID,
  USER_NOTIFICATIONS_JOB,
  USER_NOTIFICATIONS_QUEUE,
} from '../user-actions.constants';

@Injectable()
export class PersonWorkSweepScheduler implements OnModuleInit {
  private readonly logger = new Logger(PersonWorkSweepScheduler.name);

  constructor(
    @InjectQueue(USER_NOTIFICATIONS_QUEUE) private readonly queue: Queue,
    @Inject(schedulerConfig.KEY) private readonly config: ConfigType<typeof schedulerConfig>,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!this.config.enabled) {
      this.logger.warn('Scheduler DISABLED: person work notification sweep not registered');
      return;
    }

    const schedulerId = `${this.config.envPrefix}:${PERSON_WORK_SWEEP_SCHEDULER_ID}`;
    try {
      await this.queue.upsertJobScheduler(
        schedulerId,
        { pattern: PERSON_WORK_SWEEP_PATTERN, tz: this.config.timezone },
        { name: USER_NOTIFICATIONS_JOB.SWEEP_PERSON_WORK, data: {} },
      );
      this.logger.log(`[${schedulerId}] ${PERSON_WORK_SWEEP_PATTERN} ${this.config.timezone}`);
    } catch (error) {
      this.logger.error(`Failed to register ${schedulerId}: ${errorMessage(error)}`);
    }
  }
}
