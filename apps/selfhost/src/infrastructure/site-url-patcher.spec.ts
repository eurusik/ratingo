import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import * as fc from 'fast-check';

import { SITE_URL_PLACEHOLDER } from '../domain/runtime';

import { applySiteUrl } from './site-url-patcher';
import { silentLogger, withTempDir } from '../test-support/testing';

const siteUrl = fc.constantFrom(
  'http://localhost:8080',
  'http://localhost:80801',
  'https://ratingo.example.org',
  'http://192.168.1.10:8080/ratingo',
);

const prepareBuild = async (dir: string) => {
  const build = { buildDir: join(dir, 'build'), originalsDir: join(dir, 'originals') };
  const chunk = `const site="${SITE_URL_PLACEHOLDER}";const docs="https://github.com";`;
  for (const root of [build.buildDir, build.originalsDir]) {
    await mkdir(join(root, 'server'), { recursive: true });
  }
  await writeFile(join(build.originalsDir, 'server', 'chunk.js'), chunk);
  await writeFile(join(build.buildDir, 'server', 'chunk.js'), chunk);
  await writeFile(join(build.buildDir, 'untouched.js'), 'const a=1;');
  return build;
};

describe('applySiteUrl', () => {
  it('gives the same build for an address no matter which addresses were applied before', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(siteUrl, { maxLength: 3 }), siteUrl, (earlier, final) =>
        withTempDir(async (dir) => {
          const build = await prepareBuild(dir);
          for (const url of [...earlier, final]) {
            await applySiteUrl(build, url, {}, silentLogger());
          }

          expect(await readFile(join(build.buildDir, 'server', 'chunk.js'), 'utf8')).toBe(
            `const site="${final}";const docs="https://github.com";`,
          );
        }),
      ),
      { numRuns: 20 },
    );
  });

  it('leaves files without the placeholder alone and logs how many it wrote', () =>
    withTempDir(async (dir) => {
      const build = await prepareBuild(dir);
      const logger = silentLogger();

      await applySiteUrl(build, 'http://ratingo.local:8080', {}, logger);

      expect(await readFile(join(build.buildDir, 'untouched.js'), 'utf8')).toBe('const a=1;');
      expect(logger.info).toHaveBeenCalledWith('site.url_applied', {
        site_url: 'http://ratingo.local:8080',
        files: 1,
      });
    }));
});
