import { MediaType } from '@/common/enums/media-type.enum';
import { IngestionJob } from '@/modules/shared/contracts';

import { BullMqTitleImportAdapter } from './bullmq-title-import.adapter';

describe('BullMqTitleImportAdapter', () => {
  const build = () => {
    const queue = { addBulk: jest.fn().mockResolvedValue([]) };
    return { queue, adapter: new BullMqTitleImportAdapter(queue as never) };
  };

  it('queues the one-shot title sync of every title', async () => {
    const { queue, adapter } = build();

    await adapter.requestImports([
      { mediaType: MediaType.MOVIE, titleTmdbId: 550 },
      { mediaType: MediaType.SHOW, titleTmdbId: 1399 },
    ]);

    expect(queue.addBulk).toHaveBeenCalledWith([
      {
        name: IngestionJob.SYNC_MOVIE,
        data: { tmdbId: 550 },
        opts: { jobId: 'movie_550_oneshot' },
      },
      {
        name: IngestionJob.SYNC_SHOW,
        data: { tmdbId: 1399 },
        opts: { jobId: 'show_1399_oneshot' },
      },
    ]);
  });

  it('touches no queue when there is nothing to import', async () => {
    const { queue, adapter } = build();

    await adapter.requestImports([]);

    expect(queue.addBulk).not.toHaveBeenCalled();
  });
});
