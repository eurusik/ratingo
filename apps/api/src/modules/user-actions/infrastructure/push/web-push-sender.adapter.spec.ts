import { createECDH, randomBytes } from 'node:crypto';

import { Logger } from '@nestjs/common';

import { generateVAPIDKeys } from 'web-push';

import { pushDevice } from '@/modules/user-actions/push.testing';

import { WebPushSenderAdapter } from './web-push-sender.adapter';

const MESSAGE = { body: '{}', topic: 'topic', ttlSeconds: 60 };
const LONGER_THAN_ALL_RETRIES_MS = 60_000;

const browserKeys = createECDH('prime256v1');
const DEVICE = pushDevice({
  p256dh: browserKeys.generateKeys('base64url'),
  auth: randomBytes(16).toString('base64url'),
});

const answer = (status: number, headers: HeadersInit = {}) =>
  new Response(null, { status, headers });

describe('WebPushSenderAdapter', () => {
  const vapid = { ...generateVAPIDKeys(), subject: 'https://ratingo.test' };
  const sender = new WebPushSenderAdapter({ vapid, disabledReason: null });
  let fetchMock: jest.SpyInstance;

  const send = async (device = DEVICE) => {
    const delivery = sender.send(device, MESSAGE);
    await jest.advanceTimersByTimeAsync(LONGER_THAN_ALL_RETRIES_MS);
    return delivery;
  };

  beforeEach(() => {
    jest.useFakeTimers();
    fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(answer(201));
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('sends an encrypted message with its life time and topic', async () => {
    await expect(send()).resolves.toEqual({ outcome: 'sent' });
    const [url, request] = fetchMock.mock.calls[0];
    expect(url).toBe(DEVICE.endpoint);
    expect(request.headers).toMatchObject({
      TTL: '60',
      Topic: 'topic',
      Urgency: 'normal',
      Authorization: expect.stringMatching(/^vapid /),
    });
    expect(request.redirect).toBe('manual');
  });

  it('never sends to a stored address that is not a push service', async () => {
    const endpoint = 'https://169.254.169.254;.push.apple.com/latest';
    await expect(send({ ...DEVICE, endpoint })).resolves.toEqual({ outcome: 'gone' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([404, 410])('reports a device gone on %d without a retry', async (status) => {
    fetchMock.mockResolvedValue(answer(status));
    await expect(send()).resolves.toEqual({ outcome: 'gone' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([403, 302])('does not retry or follow %d', async (status) => {
    fetchMock.mockResolvedValue(answer(status, { location: 'https://attacker.example' }));
    await expect(send()).resolves.toEqual({ outcome: 'failed', reason: `HTTP ${status}` });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([429, 503])('tries again after %d', async (status) => {
    fetchMock.mockResolvedValueOnce(answer(status));
    await expect(send()).resolves.toEqual({ outcome: 'sent' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('gives up on a service that never answers', async () => {
    fetchMock.mockImplementation(
      (_url: string, { signal }: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason as Error));
        }),
    );
    await expect(send()).resolves.toEqual({ outcome: 'failed', reason: expect.any(String) });
  });

  it('does not wait for the end of an answer body', async () => {
    fetchMock.mockResolvedValue(new Response(new ReadableStream({ start: () => {} })));
    await expect(send()).resolves.toEqual({ outcome: 'sent' });
  });

  it('keeps the device address out of the logs', async () => {
    const debug = jest.spyOn(Logger.prototype, 'debug').mockImplementation();
    fetchMock.mockResolvedValue(answer(503));
    await send();
    expect(debug).toHaveBeenCalled();
    expect(JSON.stringify(debug.mock.calls)).not.toContain('fcm.googleapis.com');
  });
});
