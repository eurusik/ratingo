import { BullMqTitleCreditsRefreshAdapter } from './bullmq-title-credits-refresh.adapter';

describe('BullMqTitleCreditsRefreshAdapter', () => {
  it('queues a refresh with one job id per title and UTC day, ahead of the backfill', async () => {
    const queue = { add: jest.fn().mockResolvedValue({}) };
    const clock = { now: () => new Date('2026-12-10T23:30:00Z') };

    await new BullMqTitleCreditsRefreshAdapter(queue as never, clock).enqueueOnView('media-1');

    expect(queue.add).toHaveBeenCalledWith(
      'refresh-title-credits',
      { mediaItemId: 'media-1' },
      { jobId: 'refresh-title-credits_media-1_20261210' },
    );
  });
});
