import { MediaType } from '@/common/enums/media-type.enum';

import { BullMqTitleRefreshAdapter } from './bullmq-title-refresh.adapter';

const NOW = new Date('2026-12-31T12:00:00Z');

describe('BullMqTitleRefreshAdapter', () => {
  const queue = { add: jest.fn(), getJobState: jest.fn(), getJob: jest.fn() };
  const adapter = new BullMqTitleRefreshAdapter(queue as never, { now: () => NOW });

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('answers with the refresh that already runs for this title', async () => {
    queue.add.mockResolvedValue({ id: 'refresh_show_7_1' });

    await expect(adapter.start({ type: MediaType.SHOW, tmdbId: 7 })).resolves.toBe(
      'refresh_show_7_1',
    );
    expect(queue.add).toHaveBeenCalledWith(
      'refresh-title',
      { type: MediaType.SHOW, tmdbId: 7 },
      {
        jobId: `refresh_show_7_${NOW.getTime()}`,
        deduplication: { id: 'refresh_show_7' },
      },
    );
  });

  it.each([
    ['waiting', undefined, 'running'],
    ['active', undefined, 'running'],
    ['failed', undefined, 'failed'],
    ['completed', 'updated', 'updated'],
    ['completed', 'not_on_source', 'not_on_source'],
  ])('reads %s with outcome %s as %s', async (state, outcome, status) => {
    queue.getJobState.mockResolvedValue(state);
    queue.getJob.mockResolvedValue({ returnvalue: { outcome } });

    await expect(adapter.findStatus('refresh_show_7_1')).resolves.toBe(status);
  });

  it('knows nothing of a refresh that is gone', async () => {
    queue.getJobState.mockResolvedValueOnce('unknown').mockResolvedValueOnce('completed');
    queue.getJob.mockResolvedValue(undefined);

    await expect(adapter.findStatus('refresh_show_7_1')).resolves.toBeNull();
    await expect(adapter.findStatus('refresh_show_7_1')).resolves.toBeNull();
  });
});
