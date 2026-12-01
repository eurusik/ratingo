import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { DownloadedReleases } from './downloaded-releases';

const OLD_PROGRAM = '#!/bin/sh\necho old\n';
const NEW_PROGRAM = '#!/bin/sh\necho new\n';
const BROKEN_PROGRAM = '#!/bin/sh\nexit 7\n';
const ASSET = 'ratingo-test';

const quietInterruption = { interrupted: false, whenInterrupted: () => () => undefined };

describe('DownloadedReleases', () => {
  let folder: string;
  let commandPath: string;
  let server: Server;
  let served: Record<string, string>;

  const releases = (asset: string | null = ASSET) =>
    new DownloadedReleases({
      releasesUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
      asset,
      commandPath,
      interruption: quietInterruption,
    });

  beforeEach(async () => {
    folder = mkdtempSync(join(tmpdir(), 'ratingo-releases-'));
    commandPath = join(folder, 'ratingo');
    writeFileSync(commandPath, OLD_PROGRAM);
    chmodSync(commandPath, 0o755);
    served = { '/cli-version.txt': '2.5.0\n', [`/${ASSET}`]: NEW_PROGRAM };
    server = createServer((request, response) => {
      const body = served[request.url ?? ''];
      response.writeHead(body === undefined ? 404 : 200);
      response.end(body ?? 'Not Found');
    });
    await new Promise<void>((listening) => server.listen(0, '127.0.0.1', listening));
  });

  afterEach(async () => {
    await new Promise((closed) => server.close(closed));
    rmSync(folder, { recursive: true, force: true });
  });

  describe('latestVersion', () => {
    it('reads the version the release names', async () => {
      expect(await releases().latestVersion()).toBe('2.5.0');
    });

    it.each([
      ['the release has no version file', () => delete served['/cli-version.txt']],
      ['the file is empty', () => (served['/cli-version.txt'] = '\n')],
    ])('knows nothing when %s', async (_case, arrange) => {
      arrange();

      expect(await releases().latestVersion()).toBeNull();
    });

    it('knows nothing when the releases cannot be reached', async () => {
      const unreachable = new DownloadedReleases({
        releasesUrl: 'http://127.0.0.1:1',
        asset: ASSET,
        commandPath,
        interruption: quietInterruption,
      });

      expect(await unreachable.latestVersion()).toBeNull();
    });
  });

  describe('replaceCommand', () => {
    it('puts the new program where the old one was, still runnable', async () => {
      expect(await releases().replaceCommand()).toBe('replaced');
      expect(readFileSync(commandPath, 'utf8')).toBe(NEW_PROGRAM);
      expect(existsSync(`${commandPath}.new`)).toBe(false);
    });

    it('keeps the old program when the new one does not even start', async () => {
      served[`/${ASSET}`] = BROKEN_PROGRAM;

      expect(await releases().replaceCommand()).toBe('failed');
      expect(readFileSync(commandPath, 'utf8')).toBe(OLD_PROGRAM);
      expect(existsSync(`${commandPath}.new`)).toBe(false);
    });

    it('keeps the old program when the download fails', async () => {
      delete served[`/${ASSET}`];

      expect(await releases().replaceCommand()).toBe('failed');
      expect(readFileSync(commandPath, 'utf8')).toBe(OLD_PROGRAM);
    });

    it('says it is not allowed when the folder cannot be written to', async () => {
      chmodSync(folder, 0o555);
      try {
        expect(await releases().replaceCommand()).toBe('not-permitted');
        expect(readFileSync(commandPath, 'utf8')).toBe(OLD_PROGRAM);
      } finally {
        chmodSync(folder, 0o755);
      }
    });

    it('does nothing for a build that does not know which file it is', async () => {
      expect(await releases(null).replaceCommand()).toBe('failed');
      expect(readFileSync(commandPath, 'utf8')).toBe(OLD_PROGRAM);
    });
  });
});
