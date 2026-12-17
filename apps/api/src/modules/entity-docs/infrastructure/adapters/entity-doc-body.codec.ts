import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';

const gzipAsync = promisify(gzip);
const gunzipAsync = promisify(gunzip);

const GZIP_LEVEL = 6;

export function encodeEntityDocBody(body: unknown): Promise<Buffer> {
  return gzipAsync(Buffer.from(JSON.stringify(body), 'utf8'), { level: GZIP_LEVEL });
}

export async function decodeEntityDocBody(compressed: Buffer): Promise<unknown> {
  const json = await gunzipAsync(compressed);
  return JSON.parse(json.toString('utf8')) as unknown;
}
