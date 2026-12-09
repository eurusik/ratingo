import { MediaType } from '@/common/enums/media-type.enum';
import { NOTIFY_PERSON_WORK_JOB } from '@/modules/shared/contracts';

import { BullMqPersonWorkNotifierAdapter } from './bullmq-person-work-notifier.adapter';

describe('BullMqPersonWorkNotifierAdapter', () => {
  it('queues one notify job per title, keyed by media type and TMDB id', async () => {
    const queue = { add: jest.fn().mockResolvedValue(undefined) };
    const adapter = new BullMqPersonWorkNotifierAdapter(queue as never);

    await adapter.requestNotification({ mediaType: MediaType.SHOW, titleTmdbId: 1399 });

    expect(queue.add).toHaveBeenCalledWith(
      NOTIFY_PERSON_WORK_JOB,
      { mediaType: MediaType.SHOW, titleTmdbId: 1399 },
      expect.objectContaining({
        jobId: 'notify-person-work_show_1399',
        removeOnComplete: true,
        removeOnFail: true,
      }),
    );
    expect(queue.add.mock.calls[0][2].jobId).not.toContain(':');
  });
});
