import { Logger } from '@nestjs/common';

import type { Color, Region } from 'sharp';

import * as loader from '@/common/utils/load-sharp';
import { SharpImageProcessorAdapter } from './sharp-image-processor.adapter';

const RED = { r: 255, g: 0, b: 0 };
const SIZES = [
  { size: 'w92', maxWidth: 92 },
  { size: 'original', maxWidth: 2000 },
];

describe('SharpImageProcessorAdapter', () => {
  const processor = new SharpImageProcessorAdapter();
  let sharp: loader.SharpLibrary;
  let warned: jest.SpyInstance;

  beforeAll(async () => {
    sharp = await loader.loadSharp();
    await processor.onModuleInit();
  });

  beforeEach(() => {
    warned = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  const solid = (width: number, height: number, background: Color = RED) =>
    sharp({ create: { width, height, channels: 4, background } });

  const render = async (file: Buffer, area: Region) => {
    const rendered = await processor.render(file, { area, renditions: SIZES });
    return Promise.all(
      (rendered ?? []).map(async ({ size, content }) => ({
        size,
        content,
        metadata: await sharp(content).metadata(),
      })),
    );
  };

  it.each([
    ['jpeg', () => solid(60, 90).flatten().jpeg()],
    ['png', () => solid(60, 90).png()],
    ['webp', () => solid(60, 90).webp()],
  ])('measures a %s', async (format, draw) => {
    await expect(processor.measure(await draw().toBuffer())).resolves.toEqual({
      width: 60,
      height: 90,
      format,
      isAnimated: false,
    });
  });

  it('measures a phone photo the way a person sees it', async () => {
    const sideways = await solid(90, 60).jpeg().withMetadata({ orientation: 6 }).toBuffer();

    await expect(processor.measure(sideways)).resolves.toMatchObject({ width: 60, height: 90 });
    const [, original] = await render(sideways, { left: 0, top: 0, width: 60, height: 90 });
    expect(original.metadata).toMatchObject({ width: 60, height: 90 });
    expect(original.metadata.orientation).toBeUndefined();
  });

  it('notices an animation', async () => {
    const frames = await Promise.all(
      [RED, { r: 0, g: 0, b: 255 }].map((color) => solid(20, 30, color).png().toBuffer()),
    );
    const animated = await sharp(frames, { join: { animated: true } })
      .webp()
      .toBuffer();

    await expect(processor.measure(animated)).resolves.toMatchObject({ isAnimated: true });
  });

  it('makes every size a JPEG without the data of the camera and never enlarges', async () => {
    const file = await solid(1000, 1500)
      .jpeg()
      .withExif({ IFD0: { Copyright: 'someone' }, IFD3: { GPSLatitude: '50/1 27/1 0/1' } })
      .toBuffer();
    expect((await sharp(file).metadata()).exif).toBeDefined();

    const rendered = await render(file, { left: 0, top: 0, width: 1000, height: 1500 });

    expect(rendered.map(({ size }) => size)).toEqual(['w92', 'original']);
    expect(rendered.map(({ metadata }) => metadata)).toMatchObject([
      { format: 'jpeg', width: 92, height: 138 },
      { format: 'jpeg', width: 1000, height: 1500 },
    ]);
    for (const { metadata } of rendered) expect(metadata.exif).toBeUndefined();
  });

  it('puts transparent parts on black', async () => {
    const [small] = await render(
      await solid(200, 300, { r: 255, g: 255, b: 255, alpha: 0 }).png().toBuffer(),
      { left: 0, top: 0, width: 200, height: 300 },
    );

    const { channels } = await sharp(small.content).stats();
    expect(channels.map(({ max }) => max)).toEqual([0, 0, 0]);
  });

  it('turns print colours into those of a screen', async () => {
    const print = await solid(200, 300).flatten().toColourspace('cmyk').jpeg().toBuffer();
    expect((await sharp(print).metadata()).space).toBe('cmyk');

    const [small] = await render(print, { left: 0, top: 0, width: 200, height: 300 });
    const { channels } = await sharp(small.content).stats();

    expect(small.metadata).toMatchObject({ space: 'srgb', channels: 3 });
    expect(channels[0].mean).toBeGreaterThan(200);
    expect(channels[2].mean).toBeLessThan(60);
  });

  it('keeps only the chosen part', async () => {
    const file = await solid(300, 300, { r: 0, g: 0, b: 255 })
      .composite([{ input: await solid(100, 300).png().toBuffer(), left: 100, top: 0 }])
      .png()
      .toBuffer();

    const [, original] = await render(file, { left: 100, top: 0, width: 100, height: 300 });

    const { channels } = await sharp(original.content).stats();
    expect(channels[0].mean).toBeGreaterThan(245);
    expect(channels[2].mean).toBeLessThan(10);
  });

  it('answers null for a file that is not a picture or ends too early', async () => {
    const whole = await sharp({
      create: {
        width: 600,
        height: 900,
        channels: 3,
        background: RED,
        noise: { type: 'gaussian', mean: 128, sigma: 40 },
      },
    })
      .jpeg()
      .toBuffer();
    const cut = whole.subarray(0, Math.floor(whole.length / 2));

    await expect(processor.measure(Buffer.from('just words'))).resolves.toBeNull();
    await expect(
      processor.render(cut, {
        area: { left: 0, top: 0, width: 600, height: 900 },
        renditions: SIZES,
      }),
    ).resolves.toBeNull();
    expect(warned).toHaveBeenCalledTimes(2);
    expect(warned).toHaveBeenLastCalledWith(
      expect.objectContaining({ message: 'images.unreadable', reason: expect.any(String) }),
    );
  });

  it('refuses a small file that unpacks into a huge picture', async () => {
    const bomb = await sharp({
      create: { width: 8000, height: 5001, channels: 3, background: RED },
    })
      .png()
      .toBuffer();

    await expect(processor.measure(bomb)).resolves.toBeNull();
  });

  it('lets the server start when the library does not load', async () => {
    const logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest.spyOn(loader, 'loadSharp').mockRejectedValue(new Error('Unsupported CPU'));
    const broken = new SharpImageProcessorAdapter();

    await broken.onModuleInit();

    expect(broken.isAvailable()).toBe(false);
    expect(processor.isAvailable()).toBe(true);
    expect(logged).toHaveBeenCalledWith({
      message: 'images.processor_unavailable',
      reason: 'Unsupported CPU',
    });
  });
});
