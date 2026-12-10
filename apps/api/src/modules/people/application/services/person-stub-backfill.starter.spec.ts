import { Logger } from '@nestjs/common';

import { PersonStubBackfillStarter } from './person-stub-backfill.starter';

describe('PersonStubBackfillStarter', () => {
  afterEach(() => jest.restoreAllMocks());

  it('queues the one-time stub backfill when the worker starts', async () => {
    const jobs = { enqueueStubBackfill: jest.fn().mockResolvedValue(undefined) };

    await new PersonStubBackfillStarter(jobs as never).onApplicationBootstrap();

    expect(jobs.enqueueStubBackfill).toHaveBeenCalledTimes(1);
  });

  it('does not stop the worker from starting when Redis refuses the job', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const jobs = { enqueueStubBackfill: jest.fn().mockRejectedValue(new Error('redis down')) };

    await expect(
      new PersonStubBackfillStarter(jobs as never).onApplicationBootstrap(),
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'people.stub_backfill.enqueue_failed' }),
    );
  });
});
