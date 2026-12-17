import { EntityDocsEvictionJob } from './entity-docs-eviction.job';

describe('EntityDocsEvictionJob', () => {
  const jobWith = (budgetBytes: number | null, evictToBudget = jest.fn().mockResolvedValue(null)) =>
    new EntityDocsEvictionJob({ evictToBudget } as never, {
      profile: budgetBytes === null ? 'cloud' : 'selfhost',
      budgetBytes,
    });

  it('schedules nothing without a budget, so Cloud runs no eviction', () => {
    const job = jobWith(null);

    job.onModuleInit();

    expect(job.isScheduled()).toBe(false);
  });

  it('evicts once at start, schedules the daily run on a self-host and waits for it on shutdown', async () => {
    const evictToBudget = jest.fn().mockResolvedValue(null);
    const job = jobWith(1000, evictToBudget);

    job.onModuleInit();
    expect(job.isScheduled()).toBe(true);

    await job.onModuleDestroy();
    expect(job.isScheduled()).toBe(false);
    expect(evictToBudget).toHaveBeenCalledTimes(1);
  });

  it('logs a failed eviction instead of crashing the worker', async () => {
    const job = jobWith(1000, jest.fn().mockRejectedValue(new Error('db down')));

    await expect(job.evict()).resolves.toBeUndefined();
  });
});
