import { Logger } from '@nestjs/common';

import { MediaType } from '@/common/enums/media-type.enum';
import { IngestionJob } from '@/modules/shared/contracts';

import { BullMqTitleResyncAdapter } from './bullmq-title-resync.adapter';

const NOW = new Date('2026-12-28T12:00:00Z');

describe('BullMqTitleResyncAdapter', () => {
  const queue = { add: jest.fn() };
  const adapter = new BullMqTitleResyncAdapter(queue as never, { now: () => NOW });

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('queues one sync a minute later, under an id a finished job can not block', async () => {
    await adapter.requestResync({ type: MediaType.SHOW, tmdbId: 7 });

    expect(queue.add).toHaveBeenCalledWith(
      IngestionJob.SYNC_SHOW,
      { tmdbId: 7 },
      { jobId: `freed_show_7_${NOW.getTime()}`, delay: 60_000 },
    );
  });

  it('does not fail the finished write when the queue is down', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    queue.add.mockRejectedValue(new Error('redis down'));

    await expect(
      adapter.requestResync({ type: MediaType.SHOW, tmdbId: 7 }),
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('redis down'));
  });
});
