import { type Job } from 'bullmq';

import { PUSH_DELIVERY_JOB } from '@/modules/user-actions/user-actions.constants';

import { type PushDeliveryService } from '../push/push-delivery.service';

import { PushDeliveryWorker } from './push-delivery.worker';

describe('PushDeliveryWorker', () => {
  it('sends what is due', async () => {
    const pushDelivery = { deliverDue: jest.fn().mockResolvedValue(undefined) };
    const worker = new PushDeliveryWorker(pushDelivery as unknown as PushDeliveryService);

    await worker.process({ name: PUSH_DELIVERY_JOB } as Job);

    expect(pushDelivery.deliverDue).toHaveBeenCalledTimes(1);
  });
});
