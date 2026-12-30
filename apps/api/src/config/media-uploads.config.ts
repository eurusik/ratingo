import { registerAs } from '@nestjs/config';

export interface S3StoreSettings {
  bucket: string;
  region: string;
  endpoint: string | undefined;
  accessKeyId: string;
  secretAccessKey: string;
}

export type MediaUploadsConfig =
  | { store: 'disk'; directory: string }
  | { store: 's3'; settings: S3StoreSettings }
  | { store: 'disabled' };

const DEFAULT_S3_REGION = 'auto';

export function resolveMediaUploadsConfig(env: NodeJS.ProcessEnv): MediaUploadsConfig {
  const read = (name: string): string | undefined => env[name]?.trim() || undefined;

  const directory = read('MEDIA_UPLOADS_DIR');
  if (directory) return { store: 'disk', directory };

  const bucket = read('S3_BUCKET');
  const accessKeyId = read('S3_ACCESS_KEY_ID');
  const secretAccessKey = read('S3_SECRET_ACCESS_KEY');
  if (!bucket || !accessKeyId || !secretAccessKey) return { store: 'disabled' };

  const region = read('S3_REGION') ?? DEFAULT_S3_REGION;
  const endpoint = read('S3_ENDPOINT');
  return { store: 's3', settings: { bucket, region, endpoint, accessKeyId, secretAccessKey } };
}

export default registerAs('mediaUploads', (): MediaUploadsConfig =>
  resolveMediaUploadsConfig(process.env),
);
