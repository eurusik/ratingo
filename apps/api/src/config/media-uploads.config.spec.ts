import { resolveMediaUploadsConfig } from './media-uploads.config';

const S3 = { S3_BUCKET: 'files', S3_ACCESS_KEY_ID: 'key', S3_SECRET_ACCESS_KEY: 'secret' };

describe('media-uploads.config', () => {
  it('keeps files on the disk when a directory is given, also next to S3', () => {
    expect(resolveMediaUploadsConfig({ ...S3, MEDIA_UPLOADS_DIR: '/data/uploads' })).toEqual({
      store: 'disk',
      directory: '/data/uploads',
    });
  });

  it('uses the bucket', () => {
    expect(resolveMediaUploadsConfig({ ...S3, S3_ENDPOINT: 'https://s3.example.com' })).toEqual({
      store: 's3',
      settings: {
        bucket: 'files',
        region: 'auto',
        endpoint: 'https://s3.example.com',
        accessKeyId: 'key',
        secretAccessKey: 'secret',
      },
    });
  });

  it.each(Object.keys(S3))('is off without %s', (name) => {
    expect(resolveMediaUploadsConfig({ ...S3, [name]: ' ' })).toEqual({ store: 'disabled' });
  });
});
