import { utcDateFromDayId } from '@/common/utils/date.util';
import { IngestionJob } from '@/modules/shared/contracts';

import { PERSON_SYNC_REASON } from '@/modules/people/domain/ports/person-sync-queue.port';

import { BullMqPersonJobsAdapter } from './bullmq-person-jobs.adapter';

const NOW = utcDateFromDayId('20261209');

describe('BullMqPersonJobsAdapter', () => {
  const build = () => {
    const queue = {
      add: jest.fn().mockResolvedValue(undefined),
      addBulk: jest.fn().mockResolvedValue([]),
      getJob: jest.fn().mockResolvedValue(undefined),
    };
    return { queue, adapter: new BullMqPersonJobsAdapter(queue as never, { now: () => NOW }) };
  };

  const retainedJob = (failed: boolean) => ({
    isFailed: jest.fn().mockResolvedValue(failed),
    remove: jest.fn().mockResolvedValue(undefined),
  });

  const completedJob = (returnvalue: unknown) => ({
    isCompleted: jest.fn().mockResolvedValue(true),
    isFailed: jest.fn().mockResolvedValue(false),
    returnvalue,
    remove: jest.fn().mockResolvedValue(undefined),
  });

  it('queues one sync per person, reason and UTC day', async () => {
    const { queue, adapter } = build();

    await adapter.enqueueSync(287, PERSON_SYNC_REASON.FOLLOWED);

    expect(queue.add).toHaveBeenCalledWith(
      IngestionJob.SYNC_PERSON,
      { tmdbId: 287, reason: PERSON_SYNC_REASON.FOLLOWED },
      { jobId: 'sync-person_287_followed_20261209' },
    );
  });

  it('removes a failed job kept under the same id so the new sync is not dropped', async () => {
    const { queue, adapter } = build();
    const failed = retainedJob(true);
    queue.getJob.mockResolvedValue(failed);

    await adapter.enqueueSync(287, PERSON_SYNC_REASON.FOLLOWED);

    expect(queue.getJob).toHaveBeenCalledWith('sync-person_287_followed_20261209');
    expect(failed.remove).toHaveBeenCalled();
    expect(failed.remove.mock.invocationCallOrder[0]).toBeLessThan(
      queue.add.mock.invocationCallOrder[0],
    );
  });

  it('leaves a waiting or finished job of the same id alone', async () => {
    const { queue, adapter } = build();
    const pending = retainedJob(false);
    queue.getJob.mockResolvedValue(pending);

    await adapter.enqueueSync(287, PERSON_SYNC_REASON.VIEWED);

    expect(pending.remove).not.toHaveBeenCalled();
    expect(queue.add).toHaveBeenCalledTimes(1);
  });

  it('never shares a job id between reasons, so a failed view sync cannot drop a follow sync', async () => {
    const { queue, adapter } = build();

    await adapter.enqueueSync(287, PERSON_SYNC_REASON.VIEWED);
    await adapter.enqueueSync(287, PERSON_SYNC_REASON.FOLLOWED);
    await adapter.enqueueScheduledSyncs([287]);

    const jobIds = [
      queue.add.mock.calls[0][2].jobId,
      queue.add.mock.calls[1][2].jobId,
      queue.addBulk.mock.calls[0][0][0].opts.jobId,
    ] as string[];
    expect(new Set(jobIds).size).toBe(3);
  });

  it('bulk-adds scheduled syncs in chunks with the same job ids', async () => {
    const { queue, adapter } = build();
    const tmdbIds = Array.from({ length: 501 }, (_, index) => index + 1);

    await adapter.enqueueScheduledSyncs(tmdbIds);

    expect(queue.addBulk).toHaveBeenCalledTimes(2);
    expect(queue.addBulk.mock.calls[1][0]).toEqual([
      {
        name: IngestionJob.SYNC_PERSON,
        data: { tmdbId: 501, reason: PERSON_SYNC_REASON.SCHEDULED },
        opts: { jobId: 'sync-person_501_scheduled_20261209' },
      },
    ]);
  });

  it('keeps job ids free of colons', async () => {
    const { queue, adapter } = build();

    await adapter.enqueueScheduledSyncs([1]);
    await adapter.enqueueStubBackfill();

    const jobIds = [
      queue.addBulk.mock.calls[0][0][0].opts.jobId,
      queue.add.mock.calls[0][2].jobId,
    ] as string[];
    expect(jobIds.every((jobId) => !jobId.includes(':'))).toBe(true);
  });

  it('keeps the finished stub backfill and starts it after old workers are gone', async () => {
    const { queue, adapter } = build();

    await adapter.enqueueStubBackfill();

    expect(queue.add).toHaveBeenCalledWith(
      IngestionJob.BACKFILL_PERSON_STUBS,
      {},
      { jobId: 'backfill-person-stubs_v2', removeOnComplete: false, delay: 5 * 60 * 1000 },
    );
  });

  it('leaves a stub backfill that finished with a result, so it never runs twice', async () => {
    const { queue, adapter } = build();
    const finished = completedJob({ titles: 10, stubs: 40 });
    queue.getJob.mockResolvedValue(finished);

    await adapter.enqueueStubBackfill();

    expect(queue.getJob).toHaveBeenCalledWith('backfill-person-stubs_v2');
    expect(finished.remove).not.toHaveBeenCalled();
  });

  it('removes a stub backfill an older worker completed without running it', async () => {
    const { queue, adapter } = build();
    const skipped = completedJob(null);
    queue.getJob.mockResolvedValue(skipped);

    await adapter.enqueueStubBackfill();

    expect(skipped.remove).toHaveBeenCalled();
    expect(skipped.remove.mock.invocationCallOrder[0]).toBeLessThan(
      queue.add.mock.invocationCallOrder[0],
    );
  });

  it('removes a failed stub backfill so the next start queues it again', async () => {
    const { queue, adapter } = build();
    const failed = { ...retainedJob(true), isCompleted: jest.fn().mockResolvedValue(false) };
    queue.getJob.mockResolvedValue(failed);

    await adapter.enqueueStubBackfill();

    expect(failed.remove).toHaveBeenCalled();
  });

  it('keeps the finished document backfill and starts it after old workers are gone', async () => {
    const { queue, adapter } = build();

    await adapter.enqueueDocumentBackfill();

    expect(queue.add).toHaveBeenCalledWith(
      IngestionJob.BACKFILL_PERSON_DOCS,
      {},
      { jobId: 'backfill-person-docs_v1', removeOnComplete: false, delay: 5 * 60 * 1000 },
    );
  });

  it('queues a failed document backfill again from where it stopped', async () => {
    const { queue, adapter } = build();
    const failed = {
      ...retainedJob(true),
      isCompleted: jest.fn().mockResolvedValue(false),
      data: { afterPersonId: 'person-42' },
    };
    queue.getJob.mockResolvedValue(failed);

    await adapter.enqueueDocumentBackfill();

    expect(failed.remove).toHaveBeenCalled();
    expect(queue.add).toHaveBeenCalledWith(
      IngestionJob.BACKFILL_PERSON_DOCS,
      { afterPersonId: 'person-42' },
      expect.objectContaining({ jobId: 'backfill-person-docs_v1' }),
    );
  });
});
