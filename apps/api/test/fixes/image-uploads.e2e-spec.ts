import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { type ExecutionContext, type INestApplication, Logger } from '@nestjs/common';
import * as request from 'supertest';

import { ImageUploadsService } from '../../src/modules/fixes/application/services/image-uploads.service';
import { OwnImagesService } from '../../src/modules/fixes/application/services/own-images.service';
import { MAX_IMAGE_FILE_BYTES } from '../../src/modules/fixes/domain/constants/image.constants';
import type { NewImageUpload } from '../../src/modules/fixes/domain/entities/uploaded-image.entity';
import { IMAGE_PROCESSOR_PORT } from '../../src/modules/fixes/domain/ports/image-processor.port';
import { IMAGE_STORE_PORT } from '../../src/modules/fixes/domain/ports/image-store.port';
import { IMAGE_UPLOAD_REPOSITORY } from '../../src/modules/fixes/domain/repositories/image-upload.repository.interface';
import { IMAGE_REPOSITORY } from '../../src/modules/fixes/domain/repositories/image.repository.interface';
import { createImageStore } from '../../src/modules/fixes/infrastructure/adapters/image-store.factory';
import {
  loadSharp,
  type SharpLibrary,
} from '../../src/modules/fixes/infrastructure/adapters/load-sharp';
import { SharpImageProcessorAdapter } from '../../src/modules/fixes/infrastructure/adapters/sharp-image-processor.adapter';
import { ImageUploadsController } from '../../src/modules/fixes/presentation/controllers/image-uploads.controller';
import { MediaImagesController } from '../../src/modules/fixes/presentation/controllers/media-images.controller';
import { ModeratorJwtGuard } from '../../src/modules/fixes/presentation/guards/moderator-jwt.guard';
import { CLOCK_PORT } from '../../src/modules/shared/clock';
import { createE2eApp, createE2eTestingModule } from '../support/e2e-testing-module';

const MEDIA_ID = randomUUID();
const PATH = `/api/moderation/titles/${MEDIA_ID}/images`;
const MODERATOR = { id: randomUUID() };

describe('Image uploads e2e', () => {
  const uploads = { registerUpload: jest.fn(), markReady: jest.fn() };
  let directory: string;
  let sharp: SharpLibrary;
  let app: INestApplication;
  let poster: Buffer;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'image-uploads-'));
    sharp = await loadSharp();
    poster = await draw(1000, 1500).jpeg().toBuffer();
    const moduleFixture = await createE2eTestingModule({
      controllers: [ImageUploadsController, MediaImagesController],
      providers: [
        ImageUploadsService,
        OwnImagesService,
        { provide: IMAGE_PROCESSOR_PORT, useClass: SharpImageProcessorAdapter },
        { provide: IMAGE_STORE_PORT, useValue: createImageStore({ store: 'disk', directory }) },
        { provide: IMAGE_UPLOAD_REPOSITORY, useValue: uploads },
        { provide: IMAGE_REPOSITORY, useValue: { findTitle: () => Promise.resolve({}) } },
        { provide: CLOCK_PORT, useValue: { now: () => new Date() } },
      ],
    })
      .overrideGuard(ModeratorJwtGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          Object.assign(context.switchToHttp().getRequest(), { user: MODERATOR });
          return true;
        },
      })
      .compile();
    app = await createE2eApp(moduleFixture);
    await app.listen(0, '127.0.0.1');
  });

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    uploads.registerUpload
      .mockReset()
      .mockImplementation(({ id, path, width, height }: NewImageUpload) =>
        Promise.resolve({ id, path, width, height, isReady: false }),
      );
    uploads.markReady.mockReset().mockResolvedValue(true);
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(async () => {
    await app.close();
    await rm(directory, { recursive: true });
  });

  const draw = (width: number, height: number) =>
    sharp({ create: { width, height, channels: 3, background: '#cc3344' } });

  const send = (file: Buffer, { kind = 'poster', filename = 'poster.jpg' } = {}) =>
    request(app.getHttpServer()).post(`${PATH}?kind=${kind}`).attach('file', file, filename);

  it('turns a file into a picture that anyone can open in every size', async () => {
    const { body } = await send(poster).expect(200);

    const name = /^\/own\/(p[0-9a-f]{32}\.jpg)$/.exec(body.data.path)?.[1];
    expect(body.data).toEqual({
      path: `/own/${name}`,
      image: expect.objectContaining({ small: `/api/media-images/w342/${name}` }),
      width: 1000,
      height: 1500,
      wasCropped: false,
    });
    expect(uploads.registerUpload).toHaveBeenCalledWith(
      expect.objectContaining({ mediaItemId: MEDIA_ID, kind: 'poster', actorId: MODERATOR.id }),
    );
    for (const [size, width] of [
      ['w92', 92],
      ['w780', 780],
      ['original', 1000],
    ]) {
      const picture = await request(app.getHttpServer())
        .get(`/api/media-images/${size}/${name}`)
        .expect(200);
      await expect(sharp(picture.body).metadata()).resolves.toMatchObject({ width });
    }
  });

  it('takes a backdrop, a PNG and a WebP, whatever the file is called', async () => {
    const wide = draw(1920, 1080);
    for (const file of [await wide.png().toBuffer(), await wide.webp().toBuffer()]) {
      const { body } = await send(file, { kind: 'backdrop', filename: 'фон.txt' }).expect(200);
      expect(body.data.path).toMatch(/^\/own\/b/);
    }
  });

  it('takes a file that is larger than what the other routes allow', async () => {
    const padded = Buffer.concat([poster, Buffer.alloc(MAX_IMAGE_FILE_BYTES - poster.length)]);

    await send(padded).expect(200);
  });

  it.each<[string, () => Promise<Buffer> | Buffer, string]>([
    ['a file over the limit', () => Buffer.alloc(MAX_IMAGE_FILE_BYTES + 1, 7), 'file_too_large'],
    ['an empty file', () => Buffer.alloc(0), 'not_image'],
    ['a text named like a picture', () => Buffer.from('words'), 'not_image'],
    ['a page', () => Buffer.from('<html><script>alert(1)</script></html>'), 'not_image'],
    ['a signature with nothing behind', () => poster.subarray(0, 30), 'not_image'],
    ['a cut picture', () => poster.subarray(0, poster.length - 2000), 'not_image'],
    ['a GIF', () => draw(1000, 1500).gif().toBuffer(), 'unsupported_format'],
    ['a small poster', () => draw(400, 600).png().toBuffer(), 'too_small'],
    ['a wide poster', () => draw(1500, 1000).png().toBuffer(), 'wrong_shape'],
  ])('refuses %s', async (_, make, problem) => {
    const { body } = await send(await make()).expect(400);

    expect(body.error).toMatchObject({
      code: 'INVALID_FIX_VALUE',
      details: { field: 'media.posterPath', problem },
    });
    expect(uploads.markReady).not.toHaveBeenCalled();
  });

  it('refuses a request without a file or not in parts', async () => {
    const post = () => request(app.getHttpServer()).post(`${PATH}?kind=poster`);

    for (const sent of [post().field('note', 'no file'), post().send({ file: 'text' }), post()]) {
      const { body } = await sent.expect(400);
      expect(body.error.details.problem).toBe('not_image');
    }
  });

  it('refuses an unknown kind and a broken id before it reads the file', async () => {
    await send(poster, { kind: 'logo' }).expect(400);
    await request(app.getHttpServer())
      .post('/api/moderation/titles/the-bear/images?kind=poster')
      .attach('file', poster, 'poster.jpg')
      .expect(400);
    expect(uploads.registerUpload).not.toHaveBeenCalled();
  });

  it('answers a body that a proxy has cut, and goes on working', async () => {
    const start = [
      '--cut',
      'Content-Disposition: form-data; name="file"; filename="poster.jpg"',
      'Content-Type: image/jpeg',
      '',
      'the beginning only',
    ].join('\r\n');
    const answer = await new Promise<string>((resolve, reject) => {
      const socket = connect(app.getHttpServer().address().port, '127.0.0.1');
      let text = '';
      socket.on('data', (chunk) => (text += chunk.toString()));
      socket.on('end', () => resolve(text));
      socket.on('error', reject);
      socket.write(
        [
          `POST ${PATH}?kind=poster HTTP/1.1`,
          'Host: localhost',
          'Connection: close',
          'Content-Type: multipart/form-data; boundary=cut',
          `Content-Length: ${start.length}`,
          '',
          start,
        ].join('\r\n'),
      );
    });

    expect(answer).toContain('400 Bad Request');
    expect(answer).toContain('not_image');
    await send(poster).expect(200);
  });

  it('does not wait for the rest when the person closes the page', async () => {
    const socket = connect(app.getHttpServer().address().port, '127.0.0.1');
    await new Promise<void>((resolve) => {
      socket.write(
        `POST ${PATH}?kind=poster HTTP/1.1\r\nHost: localhost\r\nContent-Type: multipart/form-data; boundary=cut\r\nContent-Length: 5000\r\n\r\n--cut\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\n\r\nabc`,
        () => setTimeout(resolve, 100),
      );
    });
    socket.destroy();

    await send(poster).expect(200);
  });
});
