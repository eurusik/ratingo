import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { Logger } from '@nestjs/common';

import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

import { ErrorCode } from '@/common/enums/error-code.enum';

import { S3ImageStoreAdapter } from './s3-image-store.adapter';

const FILE = { size: 'w342', name: `p${'0a'.repeat(16)}.jpg` };
const SETTINGS = {
  bucket: 'files',
  region: 'auto',
  endpoint: 'http://s3.test',
  accessKeyId: 'key',
  secretAccessKey: 'secret',
};

describe('S3ImageStoreAdapter', () => {
  const store = new S3ImageStoreAdapter(SETTINGS);
  let sent: jest.SpyInstance;
  let logged: jest.SpyInstance;

  beforeEach(() => {
    sent = jest.spyOn(S3Client.prototype, 'send');
    logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  const failWith = (name: string) =>
    sent.mockRejectedValue(Object.assign(new Error('Refused'), { name }));

  it('reads the file of the asked size', async () => {
    sent.mockResolvedValue({
      Body: { transformToByteArray: () => Promise.resolve(new Uint8Array([1, 2])) },
    });

    await expect(store.read(FILE)).resolves.toEqual(Buffer.from([1, 2]));
    const [command] = sent.mock.calls[0];
    expect(command).toBeInstanceOf(GetObjectCommand);
    expect(command.input).toEqual({
      Bucket: 'files',
      Key: `media-images/${FILE.size}/${FILE.name}`,
    });
  });

  it('puts a file that can be cached for good', async () => {
    sent.mockResolvedValue({});

    await store.put(FILE, Buffer.from([1]));

    const [command] = sent.mock.calls[0];
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command.input).toEqual({
      Bucket: 'files',
      Key: `media-images/${FILE.size}/${FILE.name}`,
      Body: Buffer.from([1]),
      ContentType: 'image/jpeg',
      CacheControl: 'public, max-age=31536000, immutable',
    });
  });

  it('removes a file', async () => {
    sent.mockResolvedValue({});

    await store.remove(FILE);

    const [command] = sent.mock.calls[0];
    expect(command).toBeInstanceOf(DeleteObjectCommand);
    expect(command.input).toEqual({
      Bucket: 'files',
      Key: `media-images/${FILE.size}/${FILE.name}`,
    });
  });

  it('says that a file was not put', async () => {
    failWith('AccessDenied');

    await expect(store.put(FILE, Buffer.from([1]))).rejects.toMatchObject({
      code: ErrorCode.EXTERNAL_API_ERROR,
    });
    expect(logged).toHaveBeenCalledWith(expect.objectContaining({ message: 'images.put_failed' }));
  });

  it.each(['NoSuchKey', 'NotFound'])('has no file after %s', async (name) => {
    failWith(name);
    await expect(store.read(FILE)).resolves.toBeNull();
    expect(logged).not.toHaveBeenCalled();
  });

  it.each(['AccessDenied', 'NoSuchBucket', 'TimeoutError'])(
    'tells a broken store from a missing file: %s',
    async (name) => {
      failWith(name);
      await expect(store.read(FILE)).rejects.toMatchObject({ code: ErrorCode.EXTERNAL_API_ERROR });
      expect(logged).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'images.read_failed', reason: `${name}: Refused` }),
      );
    },
  );

  it('gives up on a store that never answers', async () => {
    jest.restoreAllMocks();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const silent = createServer(() => undefined).listen(0);
    const { port } = silent.address() as AddressInfo;
    const slowStore = new S3ImageStoreAdapter(
      { ...SETTINGS, endpoint: `http://127.0.0.1:${port}` },
      50,
    );

    await expect(slowStore.put(FILE, Buffer.from([1]))).rejects.toMatchObject({
      code: ErrorCode.EXTERNAL_API_ERROR,
    });

    slowStore.onModuleDestroy();
    silent.closeAllConnections();
    silent.close();
  });
});
