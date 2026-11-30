import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import { withTempDir } from '../test-support/testing';

import { loadStaticAssets } from './static-assets';

describe('loadStaticAssets', () => {
  it('loads the page and its files with content types and a gzipped copy', () =>
    withTempDir(async (dir) => {
      await writeFile(join(dir, 'index.html'), '<html></html>');
      await writeFile(join(dir, 'app.js'), 'console.log(1)');
      await mkdir(join(dir, 'nested'));

      const assets = await loadStaticAssets(dir);

      expect(assets.index.contentType).toBe('text/html; charset=utf-8');
      expect([...assets.byName.keys()]).toEqual(['app.js']);
      expect(assets.byName.get('app.js')?.contentType).toBe('text/javascript; charset=utf-8');
      expect(gunzipSync(assets.byName.get('app.js')?.gzipped ?? Buffer.alloc(0)).toString()).toBe(
        'console.log(1)',
      );
    }));

  it('says the page was not built when index.html is missing', () =>
    withTempDir(async (dir) => {
      await expect(loadStaticAssets(dir)).rejects.toThrow('index.html');
    }));
});
