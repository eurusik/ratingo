import { Processor, WorkerHost } from '@nestjs/bullmq';

import { type Job } from 'bullmq';

import { WithJobLogContext } from '@/common/logging/with-job-log-context.decorator';
import { PUSH_DELIVERY_QUEUE } from '@/modules/user-actions/user-actions.constants';

import { PushDeliveryService } from '../push/push-delivery.service';

@Processor(PUSH_DELIVERY_QUEUE, { concurrency: 1 })
export class PushDeliveryWorker extends WorkerHost {
  constructor(private readonly pushDelivery: PushDeliveryService) {
    super();
  }

  @WithJobLogContext(PUSH_DELIVERY_QUEUE)
  async process(_job: Job): Promise<void> {
    await this.pushDelivery.deliverDue();
  }
}
