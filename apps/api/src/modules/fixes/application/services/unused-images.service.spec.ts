import { Logger } from '@nestjs/common';

import { MediaType } from '@/common/enums/media-type.enum';

import { UnusedImagesService } from './unused-images.service';

const NOW = new Date('2026-12-30T03:10:00Z');
const DAY_BEFORE = new Date('2026-12-29T03:10:00Z');

const image = (id: string, letter = 'p') => ({
  id,
  mediaItemId: 'media',
  type: MediaType.MOVIE,
  tmdbId: 1,
  path: `/own/${letter}${'0a'.repeat(16)}.jpg`,
});

describe('UnusedImagesService', () => {
  const uploads = {
    registerUpload: jest.fn(),
    markReady: jest.fn(),
    findUnused: jest.fn(),
    claimUnused: jest.fn(),
    deleteClaimed: jest.fn(),
  };
  const store = { isEnabled: true, read: jest.fn(), put: jest.fn(), remove: jest.fn() };
  const service = new UnusedImagesService(uploads, store, { now: () => NOW });
  let logged: jest.SpyInstance;
  let failed: jest.SpyInstance;

  beforeEach(() => {
    jest.resetAllMocks();
    store.isEnabled = true;
    logged = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    failed = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    uploads.claimUnused.mockResolvedValue(true);
  });

  afterAll(() => jest.restoreAllMocks());

  it('removes every size and then the record of what nobody touched for a day', async () => {
    uploads.findUnused.mockResolvedValue([image('one'), image('two', 'b')]);

    await service.clean();

    expect(uploads.findUnused).toHaveBeenCalledWith({ touchedBefore: DAY_BEFORE, limit: 200 });
    expect(uploads.claimUnused).toHaveBeenCalledWith(image('one'), {
      touchedBefore: DAY_BEFORE,
      now: NOW,
    });
    expect(store.remove).toHaveBeenCalledTimes(7 + 5);
    expect(uploads.deleteClaimed.mock.calls).toEqual([['one'], ['two']]);
    expect(logged).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'images.cleaned', found: 2, removed: 2, failed: 0 }),
    );
  });

  it('leaves alone what someone uploaded again or published meanwhile', async () => {
    uploads.findUnused.mockResolvedValue([image('one')]);
    uploads.claimUnused.mockResolvedValue(false);

    await service.clean();

    expect(store.remove).not.toHaveBeenCalled();
    expect(uploads.deleteClaimed).not.toHaveBeenCalled();
    expect(logged).toHaveBeenCalledWith(expect.objectContaining({ kept: 1, removed: 0 }));
  });

  it('keeps the record when a file stays, and goes on with the rest', async () => {
    uploads.findUnused.mockResolvedValue([image('one'), image('two')]);
    store.remove.mockRejectedValueOnce(new Error('no access'));

    await service.clean();

    expect(uploads.deleteClaimed.mock.calls).toEqual([['two']]);
    expect(failed).toHaveBeenCalledWith(
      expect.objectContaining({
        failed: 1,
        removed: 1,
        lastFailure: expect.stringContaining('no access'),
      }),
    );
  });

  it('touches nothing when this process cannot reach the files', async () => {
    store.isEnabled = false;

    await service.clean();

    expect(uploads.findUnused).not.toHaveBeenCalled();
    expect(logged).toHaveBeenCalledWith({
      message: 'images.cleanup_skipped',
      reason: 'store_disabled',
    });
  });
});
