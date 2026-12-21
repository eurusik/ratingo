import type { Queue } from 'bullmq';

import { BullMqReplyNotifierAdapter } from './bullmq-reply-notifier.adapter';

describe('BullMqReplyNotifierAdapter', () => {
  it('queues one notify job per reply, with a colon-free job id', async () => {
    const queue = { add: jest.fn().mockResolvedValue(undefined) };
    const adapter = new BullMqReplyNotifierAdapter(queue as unknown as Queue);

    await adapter.replyCreated('reply-1');

    expect(queue.add).toHaveBeenCalledWith(
      'notify-review-reply',
      { replyId: 'reply-1' },
      expect.objectContaining({
        jobId: 'review-reply_reply-1',
        removeOnComplete: true,
        removeOnFail: true,
      }),
    );
  });
});
