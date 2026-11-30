import { readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

import { SITE_URL_PLACEHOLDER } from '../domain/runtime';

import { giveTo } from './files';
import { type Logger } from './json-logger';
import { type ServiceAccount } from './service-account';

const TEMPORARY_SUFFIX = '.ratingo-tmp';

async function* filesUnder(dir: string): AsyncGenerator<string> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* filesUnder(path);
    else if (entry.isFile()) yield path;
  }
}

export interface SiteBuild {
  buildDir: string;
  originalsDir: string;
}

export const applySiteUrl = async (
  { buildDir, originalsDir }: SiteBuild,
  siteUrl: string,
  account: ServiceAccount,
  logger: Logger,
): Promise<void> => {
  let written = 0;
  for await (const original of filesUnder(originalsDir)) {
    const target = join(buildDir, relative(originalsDir, original));
    const content = (await readFile(original, 'utf8')).split(SITE_URL_PLACEHOLDER).join(siteUrl);
    const temporary = `${target}${TEMPORARY_SUFFIX}`;
    await writeFile(temporary, content);
    await giveTo(account, temporary);
    await rename(temporary, target);
    written += 1;
  }
  logger.info('site.url_applied', { site_url: siteUrl, files: written });
};
