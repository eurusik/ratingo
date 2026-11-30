import { readdir, readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { gzipSync } from 'node:zlib';

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};
const FALLBACK_CONTENT_TYPE = 'application/octet-stream';
const INDEX_FILE = 'index.html';

export interface StaticAsset {
  body: Buffer;
  gzipped: Buffer;
  contentType: string;
}

export interface StaticAssets {
  index: StaticAsset;
  byName: ReadonlyMap<string, StaticAsset>;
}

export const loadStaticAssets = async (dir: string): Promise<StaticAssets> => {
  const byName = new Map<string, StaticAsset>();
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const body = await readFile(join(dir, entry.name));
    byName.set(entry.name, {
      body,
      gzipped: gzipSync(body),
      contentType: CONTENT_TYPES[extname(entry.name)] ?? FALLBACK_CONTENT_TYPE,
    });
  }
  const index = byName.get(INDEX_FILE);
  if (!index) throw new Error(`${dir} has no ${INDEX_FILE}; the setup page was not built`);
  byName.delete(INDEX_FILE);
  return { index, byName };
};
