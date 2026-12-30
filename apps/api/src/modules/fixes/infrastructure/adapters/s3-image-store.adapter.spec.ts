import { Logger } from '@nestjs/common';

import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';

import { ErrorCode } from '@/common/enums/error-code.enum';

import { S3ImageStoreAdapter } from './s3-image-store.adapter';

const FILE = { size: 'w342', name: `p${'0a'.repeat(16)}.jpg` };

describe('S3ImageStoreAdapter', () => {
  const store = new S3ImageStoreAdapter({
    bucket: 'files',
    region: 'auto',
    endpoint: 'http://s3.test',
    accessKeyId: 'key',
    secretAccessKey: 'secret',
  });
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
        expect.objectContaining({ msg: 'images.read_failed', reason: `${name}: Refused` }),
      );
    },
  );
});
