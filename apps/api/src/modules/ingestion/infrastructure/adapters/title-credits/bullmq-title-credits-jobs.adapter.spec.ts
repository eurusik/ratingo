import { BullMqTitleCreditsJobsAdapter } from './bullmq-title-credits-jobs.adapter';

function retainedJob(state: { completed?: boolean; failed?: boolean }) {
  return {
    isCompleted: jest.fn().mockResolvedValue(state.completed ?? false),
    isFailed: jest.fn().mockResolvedValue(state.failed ?? false),
    remove: jest.fn().mockResolvedValue(undefined),
  };
}

function build(retained?: ReturnType<typeof retainedJob>) {
  const queue = {
    add: jest.fn().mockResolvedValue({}),
    addBulk: jest.fn().mockResolvedValue([]),
    getJob: jest.fn().mockResolvedValue(retained),
  };
  return { queue, adapter: new BullMqTitleCreditsJobsAdapter(queue as never) };
}

describe('BullMqTitleCreditsJobsAdapter', () => {
  it('queues backfill refreshes in chunks of 500, behind on-view refreshes, in the given order', async () => {
    const { queue, adapter } = build();
    const ids = Array.from({ length: 1001 }, (_, index) => `m-${index}`);

    await adapter.enqueueBackfillRefreshes(ids);

    expect(queue.addBulk.mock.calls.map(([jobs]) => jobs.length)).toEqual([500, 500, 1]);
    expect(queue.addBulk.mock.calls[0][0][0]).toEqual({
      name: 'refresh-title-credits',
      data: { mediaItemId: 'm-0' },
      opts: { jobId: 'refresh-title-credits_m-0_v1', priority: 10 },
    });
    expect(queue.addBulk.mock.calls[2][0][0].data).toEqual({ mediaItemId: 'm-1000' });
  });

  it('queues nothing for an empty list', async () => {
    const { queue, adapter } = build();

    await adapter.enqueueBackfillRefreshes([]);

    expect(queue.addBulk).not.toHaveBeenCalled();
  });

  it('schedules the backfill run once per version, delayed and kept after it completes', async () => {
    const { queue, adapter } = build();

    await adapter.scheduleBackfill();

    expect(queue.getJob).toHaveBeenCalledWith('backfill-title-credits_v1');
    expect(queue.add).toHaveBeenCalledWith(
      'backfill-title-credits',
      {},
      { jobId: 'backfill-title-credits_v1', removeOnComplete: false, delay: 300_000 },
    );
  });

  it('keeps a completed run so the same version does not run again', async () => {
    const retained = retainedJob({ completed: true });
    const { adapter } = build(retained);

    await adapter.scheduleBackfill();

    expect(retained.remove).not.toHaveBeenCalled();
  });

  it('removes a failed run so the next start queues it again', async () => {
    const retained = retainedJob({ failed: true });
    const { adapter } = build(retained);

    await adapter.scheduleBackfill();

    expect(retained.remove).toHaveBeenCalled();
  });
});
