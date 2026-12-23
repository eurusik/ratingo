import type { Queue } from 'bullmq';

import { BullMqDiscussionNotifierAdapter } from './bullmq-discussion-notifier.adapter';

describe('BullMqDiscussionNotifierAdapter', () => {
  it('queues one notify job per reply, with a colon-free job id', async () => {
    const queue = { add: jest.fn().mockResolvedValue(undefined) };
    const adapter = new BullMqDiscussionNotifierAdapter(queue as unknown as Queue);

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

  it('queues one notify job per person and target, whatever the emoji', async () => {
    const queue = { add: jest.fn().mockResolvedValue(undefined) };
    const adapter = new BullMqDiscussionNotifierAdapter(queue as unknown as Queue);

    await adapter.reactionAdded({ kind: 'reply', id: 'reply-1' }, 'viewer');

    expect(queue.add).toHaveBeenCalledWith(
      'notify-review-reaction',
      { target: { kind: 'reply', id: 'reply-1' }, actorId: 'viewer' },
      expect.objectContaining({
        jobId: 'review-reaction_reply_reply-1_viewer',
        removeOnComplete: true,
        removeOnFail: true,
      }),
    );
  });
});
