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
    };
    return { queue, adapter: new BullMqPersonJobsAdapter(queue as never, { now: () => NOW }) };
  };

  it('queues one sync per person and UTC day', async () => {
    const { queue, adapter } = build();

    await adapter.enqueueSync(287, PERSON_SYNC_REASON.FOLLOWED);

    expect(queue.add).toHaveBeenCalledWith(
      IngestionJob.SYNC_PERSON,
      { tmdbId: 287, reason: PERSON_SYNC_REASON.FOLLOWED },
      { jobId: 'sync-person_287_20261209' },
    );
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
        opts: { jobId: 'sync-person_501_20261209' },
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

  it('keeps the finished stub backfill so it runs once per version', async () => {
    const { queue, adapter } = build();

    await adapter.enqueueStubBackfill();

    expect(queue.add).toHaveBeenCalledWith(
      IngestionJob.BACKFILL_PERSON_STUBS,
      {},
      { jobId: 'backfill-person-stubs_v1', removeOnComplete: false },
    );
  });
});
