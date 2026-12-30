import { Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { FixField } from '@/modules/fixes/domain/constants/fix.constants';
import { ImageKind } from '@/modules/fixes/domain/constants/image.constants';
import type { NewImageUpload } from '@/modules/fixes/domain/entities/uploaded-image.entity';

import { ImageUploadsService } from './image-uploads.service';

const NOW = new Date('2026-12-30T12:00:00Z');
const PNG = Buffer.from('\x89PNG\r\n\x1a\n and the rest', 'latin1');
const HEIC = Buffer.from('\0\0\0\x18ftypheic and the rest', 'latin1');
const POSTER_PATH = /^\/own\/p[0-9a-f]{32}\.jpg$/;

describe('ImageUploadsService', () => {
  const images = { findTitle: jest.fn(), findImage: jest.fn(), listUploads: jest.fn() };
  const uploads = {
    registerUpload: jest.fn(),
    markReady: jest.fn(),
    findUnused: jest.fn(),
    claimUnused: jest.fn(),
    deleteClaimed: jest.fn(),
  };
  const store = { isEnabled: true, read: jest.fn(), put: jest.fn(), remove: jest.fn() };
  const processor = { isAvailable: jest.fn(), measure: jest.fn(), render: jest.fn() };
  const service = new ImageUploadsService(images, uploads, store, processor, { now: () => NOW });
  let warned: jest.SpyInstance;

  beforeEach(() => {
    jest.resetAllMocks();
    store.isEnabled = true;
    warned = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    images.findTitle.mockResolvedValue({});
    processor.isAvailable.mockReturnValue(true);
    processor.measure.mockResolvedValue(measured({}));
    processor.render.mockResolvedValue([
      { size: 'w92', content: Buffer.from('small') },
      { size: 'original', content: Buffer.from('large') },
    ]);
    uploads.registerUpload.mockImplementation(({ id, path, width, height }: NewImageUpload) =>
      Promise.resolve({ id, path, width, height }),
    );
    uploads.markReady.mockResolvedValue(true);
  });

  afterAll(() => jest.restoreAllMocks());

  const measured = (rest: object) => ({
    width: 1000,
    height: 1500,
    format: 'png',
    isAnimated: false,
    ...rest,
  });

  const upload = (file = PNG) =>
    service.upload({ mediaItemId: 'media', kind: ImageKind.POSTER, file, actorId: 'nadia' });

  const expectNothingSaved = () => {
    expect(uploads.registerUpload).not.toHaveBeenCalled();
    expect(store.put).not.toHaveBeenCalled();
  };

  it('stores every size and only then calls the picture ready', async () => {
    const order: string[] = [];
    uploads.registerUpload.mockImplementation(({ id, path, width, height }: NewImageUpload) => {
      order.push('record');
      return Promise.resolve({ id, path, width, height });
    });
    store.put.mockImplementation(({ size }: { size: string }) => {
      order.push(size);
      return Promise.resolve();
    });
    uploads.markReady.mockImplementation(() => {
      order.push('ready');
      return Promise.resolve(true);
    });

    const saved = await upload();

    expect(saved).toEqual({
      path: expect.stringMatching(POSTER_PATH),
      width: 1000,
      height: 1500,
      wasCropped: false,
    });
    expect(order).toEqual(['record', 'w92', 'original', 'ready']);
    expect(store.put).toHaveBeenCalledWith(
      { size: 'w92', name: saved.path.replace('/own/', '') },
      Buffer.from('small'),
    );
    expect(uploads.registerUpload).toHaveBeenCalledWith(
      expect.objectContaining({
        contentHash: expect.stringMatching(/^[0-9a-f]{64}$/),
        actorId: 'nadia',
        now: NOW,
      }),
    );
  });

  it('cuts the edges and says so', async () => {
    processor.measure.mockResolvedValue(measured({ width: 4320, height: 6000 }));

    await expect(upload()).resolves.toMatchObject({ width: 2000, height: 3000, wasCropped: true });
    expect(processor.render).toHaveBeenCalledWith(
      PNG,
      expect.objectContaining({ area: { left: 160, top: 0, width: 4000, height: 6000 } }),
    );
  });

  it('gives the same picture for the same file and brings back files the store has lost', async () => {
    const name = `p${'0'.repeat(32)}.jpg`;
    const known = { id: 'old', path: `/own/${name}`, width: 1000, height: 1500 };
    uploads.registerUpload.mockResolvedValue(known);

    await expect(upload()).resolves.toMatchObject({ path: known.path });
    expect(store.put).toHaveBeenCalledWith({ size: 'original', name }, expect.any(Buffer));
    expect(uploads.markReady).toHaveBeenCalledWith('old', NOW);
  });

  it.each([
    ['a phone format', HEIC, {}, 'unsupported_format', { format: 'heic' }],
    ['an animation', PNG, { isAnimated: true }, 'unsupported_format', { isAnimated: true }],
    ['a file that lies about itself', PNG, { format: null }, 'unsupported_format', {}],
    ['a text', Buffer.from('words'), {}, 'not_image', {}],
    ['a small one', PNG, { width: 499 }, 'too_small', { width: 499, height: 1500 }],
    ['a square', PNG, { width: 1500 }, 'wrong_shape', { width: 1500, height: 1500 }],
  ])('refuses %s', async (_, file, size, problem, details) => {
    processor.measure.mockResolvedValue(measured(size));

    await expect(upload(file)).rejects.toMatchObject({
      code: ErrorCode.INVALID_FIX_VALUE,
      details: { field: FixField.MEDIA_POSTER, problem, ...details },
    });
    expectNothingSaved();
    expect(warned).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'images.upload_refused', problem }),
    );
  });

  it('does not give a phone format or a text to the decoder', async () => {
    await expect(upload(HEIC)).rejects.toBeDefined();
    await expect(upload(Buffer.from('words'))).rejects.toBeDefined();
    expect(processor.measure).not.toHaveBeenCalled();
  });

  it('refuses a file that cannot be read to the end', async () => {
    processor.render.mockResolvedValue(null);

    await expect(upload()).rejects.toMatchObject({ details: { problem: 'not_image' } });
    expect(uploads.markReady).not.toHaveBeenCalled();
  });

  it('does not call a picture ready when its files were not stored', async () => {
    store.put.mockRejectedValue(new Error('disk is full'));

    await expect(upload()).rejects.toThrow('disk is full');
    expect(uploads.markReady).not.toHaveBeenCalled();
  });

  it.each([
    ['there is nowhere to keep files', false, true],
    ['the library did not load', true, false],
  ])('is off when %s', async (_, isEnabled, isAvailable) => {
    store.isEnabled = isEnabled;
    processor.isAvailable.mockReturnValue(isAvailable);

    expect(service.isAvailable()).toBe(false);
    await expect(upload()).rejects.toMatchObject({ code: ErrorCode.FEATURE_DISABLED });
    expect(images.findTitle).not.toHaveBeenCalled();
  });

  it('answers 404 for an unknown title', async () => {
    images.findTitle.mockResolvedValue(null);

    await expect(upload()).rejects.toMatchObject({ code: ErrorCode.MEDIA_NOT_FOUND });
    expectNothingSaved();
  });

  it('works on two files at once, and the next one waits for its turn', async () => {
    let finish = () => {};
    const wait = new Promise<void>((resolve) => {
      finish = resolve;
    });
    store.put.mockReturnValue(wait);
    const running = [upload(), upload()];

    await expect(upload()).rejects.toMatchObject({ code: ErrorCode.RATE_LIMITED });
    finish();
    await Promise.all(running);

    await expect(upload()).resolves.toBeDefined();
  });
});
