import { BullMqTitleCreditsJobsAdapter } from './bullmq-title-credits-jobs.adapter';

function build() {
  const queue = {
    addBulk: jest.fn().mockResolvedValue([]),
    getJobCounts: jest
      .fn()
      .mockResolvedValue({ waiting: 3, prioritized: 0, delayed: 1, active: 2, completed: 90 }),
  };
  const clock = { now: () => new Date('2026-12-10T23:30:00Z') };
  return { queue, adapter: new BullMqTitleCreditsJobsAdapter(queue as never, clock) };
}

describe('BullMqTitleCreditsJobsAdapter', () => {
  it('queues refreshes in chunks of 500 with one job id per title and UTC day, in order', async () => {
    const { queue, adapter } = build();
    const ids = Array.from({ length: 1001 }, (_, index) => `m-${index}`);

    await adapter.enqueueRefreshes(ids);

    expect(queue.addBulk.mock.calls.map(([jobs]) => jobs.length)).toEqual([500, 500, 1]);
    expect(queue.addBulk.mock.calls[0][0][0]).toEqual({
      name: 'refresh-title-credits',
      data: { mediaItemId: 'm-0' },
      opts: { jobId: 'refresh-title-credits_m-0_20261210' },
    });
    expect(queue.addBulk.mock.calls[2][0][0].data).toEqual({ mediaItemId: 'm-1000' });
  });

  it('queues nothing for an empty list', async () => {
    const { queue, adapter } = build();

    await adapter.enqueueRefreshes([]);

    expect(queue.addBulk).not.toHaveBeenCalled();
  });

  it('counts the refreshes still waiting, delayed or running, not finished ones', async () => {
    const { queue, adapter } = build();

    await expect(adapter.countPendingRefreshes()).resolves.toBe(6);
    expect(queue.getJobCounts).toHaveBeenCalledWith('waiting', 'prioritized', 'delayed', 'active');
  });
});
