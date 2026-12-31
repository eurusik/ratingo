import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { type INestApplication, Logger } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import * as request from 'supertest';

import {
  buildThrottlerTiers,
  ThrottlerRealIpGuard,
} from '../../src/common/guards/throttler-realip.guard';
import { OwnImagesService } from '../../src/modules/fixes/application/services/own-images.service';
import { IMAGE_STORE_PORT } from '../../src/modules/fixes/domain/ports/image-store.port';
import { createImageStore } from '../../src/modules/fixes/infrastructure/adapters/image-store.factory';
import { MediaImagesController } from '../../src/modules/fixes/presentation/controllers/media-images.controller';
import { createE2eApp, createE2eTestingModule } from '../support/e2e-testing-module';

const BASE = '/api/media-images';
const FILE = `p${'0a'.repeat(16)}.jpg`;
const OLD_BACKDROP = `b${'0a'.repeat(16)}.jpg`;
const PICTURE = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]);
const SMALL_COMMON_LIMIT = 2;

describe('Media images e2e', () => {
  let directory: string;
  let app: INestApplication;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'media-images-'));
    await mkdir(join(directory, 'media-images', 'w342'), { recursive: true });
    await mkdir(join(directory, 'media-images', 'w500', FILE), { recursive: true });
    await writeFile(join(directory, 'media-images', 'w342', FILE), PICTURE);
    await mkdir(join(directory, 'media-images', 'original'), { recursive: true });
    await writeFile(join(directory, 'media-images', 'original', OLD_BACKDROP), PICTURE);
    const moduleFixture = await createE2eTestingModule({
      imports: [ThrottlerModule.forRoot({ throttlers: buildThrottlerTiers(SMALL_COMMON_LIMIT) })],
      controllers: [MediaImagesController],
      providers: [
        OwnImagesService,
        { provide: IMAGE_STORE_PORT, useValue: createImageStore({ store: 'disk', directory }) },
        { provide: APP_GUARD, useClass: ThrottlerRealIpGuard },
      ],
    }).compile();
    app = await createE2eApp(moduleFixture);
  });

  afterAll(async () => {
    await app.close();
    await rm(directory, { recursive: true });
  });

  const read = (path: string) => request(app.getHttpServer()).get(`${BASE}/${path}`);

  it('gives the picture to anyone and lets it be kept for good', async () => {
    const { headers, body } = await read(`w342/${FILE}`)
      .set('Origin', 'https://elsewhere.example')
      .expect(200);

    expect(body).toEqual(PICTURE);
    expect(headers).toMatchObject({
      'content-type': 'image/jpeg',
      'content-length': String(PICTURE.length),
      'cache-control': 'public, max-age=31536000, immutable',
      'access-control-allow-origin': '*',
      'x-content-type-options': 'nosniff',
    });
  });

  it('gives the largest file of a backdrop that has no wide one', async () => {
    const { headers, body } = await read(`w1920/${OLD_BACKDROP}`).expect(200);

    expect(body).toEqual(PICTURE);
    expect(headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  it.each([
    `w1280/${OLD_BACKDROP}`,
    `w154/${FILE}`,
    `w1280/${FILE}`,
    `w342/${FILE.replace('p', 'x')}`,
    `w342/..%2Fw342%2F${FILE}`,
    `..%2F..%2Fetc/passwd`,
  ])('does not find %s and does not remember that for long', async (path) => {
    const { headers, body } = await read(path).expect(404);
    expect(body.error.code).toBe('RESOURCE_NOT_FOUND');
    expect(headers['cache-control']).toBe('public, max-age=60');
  });

  it('says that the store is broken, not that the picture is missing', async () => {
    const logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const { headers } = await read(`w500/${FILE}`).expect(502);

    expect(headers['cache-control']).toBeUndefined();
    expect(logged).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'images.read_failed',
        key: `media-images/w500/${FILE}`,
        reason: expect.stringContaining('EISDIR'),
      }),
    );
    logged.mockRestore();
  });

  it('has a limit of its own, so a page full of pictures does not use up the common one', async () => {
    for (let count = 0; count <= SMALL_COMMON_LIMIT; count += 1) {
      await read(`w342/${FILE}`).expect(200);
    }
  });
});
