import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';

import { type Queue } from 'bullmq';

import { errorMessage } from '@/common/utils/error.utils';
import schedulerConfig from '@/config/scheduler.config';
import webPushConfig from '@/config/web-push.config';
import {
  PUSH_DELIVERY_PATTERN,
  PUSH_DELIVERY_SCHEDULER_ID,
  USER_NOTIFICATIONS_JOB,
  USER_NOTIFICATIONS_QUEUE,
} from '@/modules/user-actions/user-actions.constants';

@Injectable()
export class PushDeliveryScheduler implements OnModuleInit {
  private readonly logger = new Logger(PushDeliveryScheduler.name);

  constructor(
    @InjectQueue(USER_NOTIFICATIONS_QUEUE) private readonly queue: Queue,
    @Inject(schedulerConfig.KEY) private readonly scheduler: ConfigType<typeof schedulerConfig>,
    @Inject(webPushConfig.KEY) private readonly push: ConfigType<typeof webPushConfig>,
  ) {}

  async onModuleInit(): Promise<void> {
    const schedulerId = `${this.scheduler.envPrefix}:${PUSH_DELIVERY_SCHEDULER_ID}`;
    try {
      if (this.push.vapid) await this.register(schedulerId);
      else await this.unregister(schedulerId);
    } catch (error) {
      this.logger.error({
        message: 'push.scheduler.failed',
        schedulerId,
        reason: errorMessage(error),
      });
    }
  }

  private async register(schedulerId: string): Promise<void> {
    await this.queue.upsertJobScheduler(
      schedulerId,
      { pattern: PUSH_DELIVERY_PATTERN },
      {
        name: USER_NOTIFICATIONS_JOB.DELIVER_PUSH,
        data: {},
        opts: { attempts: 1, removeOnComplete: true },
      },
    );
    this.logger.log({ message: 'push.scheduler.registered', schedulerId });
  }

  private async unregister(schedulerId: string): Promise<void> {
    await this.queue.removeJobScheduler(schedulerId);
    const { disabledReason } = this.push;
    if (disabledReason) {
      this.logger.error({ message: 'push.disabled', reason: disabledReason });
    } else {
      this.logger.log({ message: 'push.disabled', reason: 'VAPID keys are not set' });
    }
  }
}
