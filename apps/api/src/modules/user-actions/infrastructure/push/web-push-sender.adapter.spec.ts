import * as webPush from 'web-push';

import { pushDevice } from '@/modules/user-actions/push.testing';

import { WebPushSenderAdapter } from './web-push-sender.adapter';

jest.mock('web-push', () => ({
  ...jest.requireActual('web-push'),
  sendNotification: jest.fn(),
}));
jest.mock('node:timers/promises', () => ({ setTimeout: jest.fn() }));

const VAPID = { publicKey: 'public', privateKey: 'private', subject: 'https://ratingo.test' };
const MESSAGE = { body: '{}', topic: 'topic', ttlSeconds: 60 };
const sendNotification = webPush.sendNotification as jest.Mock;
const refusal = (status: number) =>
  new webPush.WebPushError('refused', status, {}, '', pushDevice().endpoint);

describe('WebPushSenderAdapter', () => {
  const sender = new WebPushSenderAdapter({ vapid: VAPID, disabledReason: null });
  const send = () => sender.send(pushDevice(), MESSAGE);

  beforeEach(() => sendNotification.mockReset());

  it('passes the life time and the topic on', async () => {
    sendNotification.mockResolvedValue({});
    await expect(send()).resolves.toEqual({ outcome: 'sent' });
    expect(sendNotification).toHaveBeenCalledWith(
      { endpoint: pushDevice().endpoint, keys: { p256dh: 'p', auth: 'a' } },
      '{}',
      expect.objectContaining({ TTL: 60, topic: 'topic', vapidDetails: VAPID }),
    );
  });

  it.each([404, 410])('reports a device gone on %d without a retry', async (status) => {
    sendNotification.mockRejectedValue(refusal(status));
    await expect(send()).resolves.toEqual({ outcome: 'gone' });
    expect(sendNotification).toHaveBeenCalledTimes(1);
  });

  it('does not retry a refusal', async () => {
    sendNotification.mockRejectedValue(refusal(403));
    await expect(send()).resolves.toEqual({ outcome: 'failed', reason: 'HTTP 403' });
    expect(sendNotification).toHaveBeenCalledTimes(1);
  });

  it.each([[refusal(429)], [refusal(503)], [new Error('Socket timeout')]])(
    'tries again after %s',
    async (error) => {
      sendNotification.mockRejectedValueOnce(error).mockResolvedValue({});
      await expect(send()).resolves.toEqual({ outcome: 'sent' });
      expect(sendNotification).toHaveBeenCalledTimes(2);
    },
  );

  it('gives up after two retries', async () => {
    sendNotification.mockRejectedValue(new Error('Socket timeout'));
    await expect(send()).resolves.toEqual({ outcome: 'failed', reason: 'Socket timeout' });
    expect(sendNotification).toHaveBeenCalledTimes(3);
  });
});
