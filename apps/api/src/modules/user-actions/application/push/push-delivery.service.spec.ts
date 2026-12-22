import { Logger } from '@nestjs/common';

import type { PushRecipient } from '@/modules/user-actions/domain/push/push-candidate.entity';
import type { PushDelivery } from '@/modules/user-actions/domain/push/push-sender.port';
import {
  NOON_IN_KYIV as NOW,
  pushDevice,
  replyCandidate,
} from '@/modules/user-actions/push.testing';

import type { NotificationsService } from '../notifications.service';

import { PushDeliveryService } from './push-delivery.service';

const VAPID = { publicKey: 'public', privateKey: 'private', subject: 'https://ratingo.test' };

function recipient(userId: string, ...deviceIds: string[]): PushRecipient {
  return {
    userId,
    devices: deviceIds.map((id) => pushDevice({ id })),
    candidates: [replyCandidate()],
  };
}

function setup(recipients: PushRecipient[], outcomes: Record<string, PushDelivery> = {}) {
  const order: string[] = [];
  const candidates = {
    findRecipients: jest.fn().mockResolvedValue(recipients),
    claim: jest.fn(async (ids: string[]) => {
      order.push('claim');
      return ids;
    }),
    skipTitle: jest.fn(),
  };
  const devices = {
    register: jest.fn(),
    keepNewest: jest.fn(),
    remove: jest.fn(),
    removeByIds: jest.fn(),
    markActive: jest.fn(),
  };
  const sender = {
    send: jest.fn(async ({ id }: { id: string }) => {
      order.push(`send ${id}`);
      return outcomes[id] ?? ({ outcome: 'sent' } as const);
    }),
  };
  const notifications = { getUnreadSummary: jest.fn().mockResolvedValue({ unreadCount: 2 }) };
  const create = (vapid: typeof VAPID | null = VAPID) =>
    new PushDeliveryService(
      { vapid, disabledReason: null },
      candidates,
      devices,
      sender,
      { now: () => NOW },
      notifications as unknown as NotificationsService,
    );
  return { create, candidates, devices, sender, order };
}

describe('PushDeliveryService', () => {
  let logged: { log: jest.SpyInstance; error: jest.SpyInstance };

  beforeEach(() => {
    logged = {
      log: jest.spyOn(Logger.prototype, 'log').mockImplementation(),
      error: jest.spyOn(Logger.prototype, 'error').mockImplementation(),
    };
  });

  afterEach(() => jest.restoreAllMocks());

  it('claims the news before sending it to every device', async () => {
    const { create, order } = setup([recipient('u1', 'phone', 'laptop')]);
    await create().deliverDue();
    expect(order).toEqual(['claim', 'send phone', 'send laptop']);
  });

  it('sends nothing when the news was read or taken in between', async () => {
    const { create, candidates, sender } = setup([recipient('u1', 'phone')]);
    candidates.claim.mockResolvedValue([]);
    await create().deliverDue();
    expect(sender.send).not.toHaveBeenCalled();
    expect(logged.log).not.toHaveBeenCalled();
  });

  it('forgets a device the push service no longer knows', async () => {
    const { create, devices } = setup([recipient('u1', 'phone', 'old')], {
      old: { outcome: 'gone' },
    });
    await create().deliverDue();
    expect(devices.removeByIds).toHaveBeenCalledWith(['old']);
  });

  it('keeps a refused device and logs the reason without its address', async () => {
    const { create, devices } = setup([recipient('u1', 'phone')], {
      phone: { outcome: 'failed', reason: 'HTTP 403' },
    });
    await create().deliverDue();
    expect(devices.removeByIds).toHaveBeenCalledWith([]);
    expect(logged.error).toHaveBeenCalledWith({
      message: 'push.delivery.failed',
      failed: 1,
      reasons: ['HTTP 403'],
    });
    expect(JSON.stringify(logged.error.mock.calls)).not.toContain('fcm.googleapis.com');
  });

  it('goes on to the next person when one fails', async () => {
    const { create, candidates, sender } = setup([
      recipient('u1', 'phone'),
      recipient('u2', 'laptop'),
    ]);
    candidates.claim.mockRejectedValueOnce(new Error('db down'));
    await create().deliverDue();
    expect(sender.send).toHaveBeenCalledTimes(1);
    expect(logged.error).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'push.recipient.failed', userId: 'u1' }),
    );
  });

  it('does nothing without server keys', async () => {
    const { create, candidates } = setup([recipient('u1', 'phone')]);
    await create(null).deliverDue();
    expect(candidates.findRecipients).not.toHaveBeenCalled();
  });
});
