import { Logger } from '@nestjs/common';

import { MediaSyncedEvent } from '@/modules/ingestion/public';

import { TitleCreditsStubListener } from './title-credits-stub.listener';

describe('TitleCreditsStubListener', () => {
  afterEach(() => jest.restoreAllMocks());

  it('upserts stubs for the synced title', async () => {
    const stubs = { upsertFromTitle: jest.fn().mockResolvedValue(undefined) };

    await new TitleCreditsStubListener(stubs as never).handleMediaSynced(
      new MediaSyncedEvent(550, 'movie', 'media-1'),
    );

    expect(stubs.upsertFromTitle).toHaveBeenCalledWith('media-1');
  });

  it('logs and swallows a failure so the title sync is not affected', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const stubs = { upsertFromTitle: jest.fn().mockRejectedValue(new Error('db down')) };

    await expect(
      new TitleCreditsStubListener(stubs as never).handleMediaSynced(
        new MediaSyncedEvent(550, 'movie', 'media-1'),
      ),
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'people.stubs.title_upsert_failed', reason: 'db down' }),
    );
  });
});
