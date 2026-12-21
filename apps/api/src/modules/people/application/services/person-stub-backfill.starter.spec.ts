import { Logger } from '@nestjs/common';

import { resolvePeopleStubsConfig } from '@/config/people-stubs.config';

import { PersonStubBackfillStarter } from './person-stub-backfill.starter';

const backfillOn = resolvePeopleStubsConfig({ PEOPLE_STUB_BACKFILL_ON_START: 'true' });
const backfillOff = resolvePeopleStubsConfig({});

describe('PersonStubBackfillStarter', () => {
  afterEach(() => jest.restoreAllMocks());

  it('queues nothing by default, since readers no longer need stub rows', async () => {
    const jobs = { enqueueStubBackfill: jest.fn().mockResolvedValue(undefined) };

    await new PersonStubBackfillStarter(jobs as never, backfillOff).onApplicationBootstrap();

    expect(jobs.enqueueStubBackfill).not.toHaveBeenCalled();
  });

  it('queues the stub backfill when it is turned on to restore stubs', async () => {
    const jobs = { enqueueStubBackfill: jest.fn().mockResolvedValue(undefined) };

    await new PersonStubBackfillStarter(jobs as never, backfillOn).onApplicationBootstrap();

    expect(jobs.enqueueStubBackfill).toHaveBeenCalledTimes(1);
  });

  it('does not stop the worker from starting when Redis refuses the job', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const jobs = { enqueueStubBackfill: jest.fn().mockRejectedValue(new Error('redis down')) };

    await expect(
      new PersonStubBackfillStarter(jobs as never, backfillOn).onApplicationBootstrap(),
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'people.stub_backfill.enqueue_failed' }),
    );
  });
});
