import { Logger } from '@nestjs/common';

import { PersonDocumentBackfillStarter } from './person-document-backfill.starter';

describe('PersonDocumentBackfillStarter', () => {
  afterEach(() => jest.restoreAllMocks());

  it('queues the one-time document backfill when the worker starts', async () => {
    const jobs = { enqueueDocumentBackfill: jest.fn().mockResolvedValue(undefined) };

    await new PersonDocumentBackfillStarter(jobs as never).onApplicationBootstrap();

    expect(jobs.enqueueDocumentBackfill).toHaveBeenCalledTimes(1);
  });

  it('does not stop the worker from starting when Redis refuses the job', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const jobs = { enqueueDocumentBackfill: jest.fn().mockRejectedValue(new Error('redis down')) };

    await expect(
      new PersonDocumentBackfillStarter(jobs as never).onApplicationBootstrap(),
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'people.doc_backfill.enqueue_failed' }),
    );
  });
});
