import { execFile } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { rename, rm } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { type ReadableStream } from 'node:stream/web';

import { type CommandReleases, type CommandReplacement } from '../application/ports';

import { type AbortSource } from './interrupt-handling';

const VERSION_FILE = 'cli-version.txt';
const FRESH_SUFFIX = '.new';
const EXECUTABLE = 0o755;
const VERSION_TIMEOUT_MS = 10_000;
const TRIAL_TIMEOUT_MS = 20_000;
const TRIAL_ARGUMENTS = ['--help'];
const NOT_PERMITTED = ['EACCES', 'EPERM', 'EROFS', 'EBUSY'];

export interface ReleaseSource {
  releasesUrl: string;
  asset: string | null;
  commandPath: string;
  interruption: AbortSource;
}

const runsAtAll = (program: string): Promise<boolean> =>
  new Promise((resolve) => {
    execFile(program, TRIAL_ARGUMENTS, { timeout: TRIAL_TIMEOUT_MS }, (error) =>
      resolve(error === null),
    );
  });

const outcomeOf = (error: unknown): CommandReplacement =>
  NOT_PERMITTED.includes((error as NodeJS.ErrnoException).code ?? '') ? 'not-permitted' : 'failed';

export class DownloadedReleases implements CommandReleases {
  constructor(private readonly source: ReleaseSource) {}

  async latestVersion(): Promise<string | null> {
    try {
      const response = await fetch(`${this.source.releasesUrl}/${VERSION_FILE}`, {
        signal: AbortSignal.timeout(VERSION_TIMEOUT_MS),
      });
      if (!response.ok) return null;
      return (await response.text()).trim() || null;
    } catch {
      return null;
    }
  }

  async replaceCommand(): Promise<CommandReplacement> {
    const { asset, commandPath } = this.source;
    if (asset === null) return 'failed';
    const fresh = `${commandPath}${FRESH_SUFFIX}`;
    try {
      await this.download(`${this.source.releasesUrl}/${asset}`, fresh);
      if (!(await runsAtAll(fresh))) {
        await rm(fresh, { force: true });
        return 'failed';
      }
      await rename(fresh, commandPath);
      return 'replaced';
    } catch (error) {
      await rm(fresh, { force: true }).catch(() => undefined);
      return outcomeOf(error);
    }
  }

  private async download(url: string, target: string): Promise<void> {
    const cancel = new AbortController();
    const stopWatching = this.source.interruption.whenInterrupted(() => cancel.abort());
    try {
      const response = await fetch(url, { signal: cancel.signal });
      if (!response.ok || response.body === null) throw new Error(`HTTP ${response.status}`);
      await pipeline(
        Readable.fromWeb(response.body as ReadableStream),
        createWriteStream(target, { mode: EXECUTABLE }),
      );
    } finally {
      stopWatching();
    }
  }
}
