import { Logger } from '@nestjs/common';

import { TitleCreditsRefreshRequester } from './title-credits-refresh-requester.service';

const missing = { mediaItemId: 'media-1', fullCreditsStored: false };

function build() {
  const gate = {
    tryAcquire: jest.fn().mockResolvedValue({ acquired: true, token: 'token-1' }),
    release: jest.fn().mockResolvedValue(undefined),
  };
  const queue = { enqueueOnView: jest.fn().mockResolvedValue(undefined) };
  return { gate, queue, requester: new TitleCreditsRefreshRequester(gate, queue) };
}

describe('TitleCreditsRefreshRequester', () => {
  afterEach(() => jest.restoreAllMocks());

  it('queues a refresh once a day for a title without full credits', async () => {
    const { gate, queue, requester } = build();

    await requester.requestWhenMissing(missing);

    expect(gate.tryAcquire).toHaveBeenCalledWith('credits-refresh:cooldown:v1:media-1', 86_400);
    expect(queue.enqueueOnView).toHaveBeenCalledWith('media-1');
  });

  it('touches neither Redis nor the queue when the full credits are stored', async () => {
    const { gate, queue, requester } = build();

    await requester.requestWhenMissing({ ...missing, fullCreditsStored: true });

    expect(gate.tryAcquire).not.toHaveBeenCalled();
    expect(queue.enqueueOnView).not.toHaveBeenCalled();
  });

  it('queues nothing while the title was already asked for today', async () => {
    const { gate, queue, requester } = build();
    gate.tryAcquire.mockResolvedValue({ acquired: false, expiresInSeconds: 600 });

    await requester.requestWhenMissing(missing);

    expect(queue.enqueueOnView).not.toHaveBeenCalled();
  });

  it('reopens the day when the queue refuses the job, and never throws', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { gate, queue, requester } = build();
    queue.enqueueOnView.mockRejectedValue(new Error('redis down'));

    await expect(requester.requestWhenMissing(missing)).resolves.toBeUndefined();

    expect(gate.release).toHaveBeenCalledWith('credits-refresh:cooldown:v1:media-1', 'token-1');
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'catalog.credits_refresh.request_failed',
        mediaItemId: 'media-1',
        reason: 'redis down',
      }),
    );
  });

  it('keeps the enqueue failure as the reason when reopening the day fails too', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { gate, queue, requester } = build();
    queue.enqueueOnView.mockRejectedValue(new Error('queue refused'));
    gate.release.mockRejectedValue(new Error('connection reset'));

    await requester.requestWhenMissing(missing);

    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'catalog.credits_refresh.cooldown_release_failed',
        reason: 'connection reset',
      }),
    );
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'catalog.credits_refresh.request_failed',
        reason: 'queue refused',
      }),
    );
  });

  it('never throws when Redis is down', async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { gate, queue, requester } = build();
    gate.tryAcquire.mockRejectedValue(new Error('connection refused'));

    await expect(requester.requestWhenMissing(missing)).resolves.toBeUndefined();
    expect(queue.enqueueOnView).not.toHaveBeenCalled();
  });
});
