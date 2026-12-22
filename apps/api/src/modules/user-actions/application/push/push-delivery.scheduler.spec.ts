import { Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';

import type { Queue } from 'bullmq';

import type schedulerConfig from '@/config/scheduler.config';
import type { WebPushConfig } from '@/config/web-push.config';

import { PushDeliveryScheduler } from './push-delivery.scheduler';

const VAPID = { publicKey: 'public', privateKey: 'private', subject: 'https://ratingo.test' };

function setup(push: WebPushConfig) {
  const queue = { upsertJobScheduler: jest.fn(), removeJobScheduler: jest.fn() };
  const scheduler = new PushDeliveryScheduler(
    queue as unknown as Queue,
    { enabled: false, envPrefix: 'dev', timezone: 'UTC', jobs: [] } as ConfigType<
      typeof schedulerConfig
    >,
    push,
  );
  return { scheduler, queue };
}

describe('PushDeliveryScheduler', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  it('runs every minute when keys are set, even with the other schedules off', async () => {
    const { scheduler, queue } = setup({ vapid: VAPID, disabledReason: null });
    await scheduler.onModuleInit();
    expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
      'dev:push-delivery',
      { pattern: '* * * * *' },
      expect.objectContaining({ name: 'deliver-push' }),
    );
  });

  it('removes the schedule when the keys are gone', async () => {
    const { scheduler, queue } = setup({ vapid: null, disabledReason: null });
    await scheduler.onModuleInit();
    expect(queue.removeJobScheduler).toHaveBeenCalledWith('dev:push-delivery');
    expect(queue.upsertJobScheduler).not.toHaveBeenCalled();
    expect(Logger.prototype.error).not.toHaveBeenCalled();
  });

  it('says loudly that the keys are broken', async () => {
    const { scheduler } = setup({ vapid: null, disabledReason: 'VAPID_SUBJECT is malformed' });
    await scheduler.onModuleInit();
    expect(Logger.prototype.error).toHaveBeenCalledWith({
      message: 'push.disabled',
      reason: 'VAPID_SUBJECT is malformed',
    });
  });
});
