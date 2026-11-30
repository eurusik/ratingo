import { spawn } from 'node:child_process';

export type Probe = () => Promise<boolean>;

const POLL_INTERVAL_MS = 1_000;
const HTTP_PROBE_TIMEOUT_MS = 3_000;
const MS_PER_SECOND = 1_000;

export class NotReadyError extends Error {
  constructor(name: string, timeoutMs: number) {
    super(`${name} was not ready after ${Math.round(timeoutMs / MS_PER_SECOND)}s`);
    this.name = 'NotReadyError';
  }
}

export class StartAbortedError extends Error {
  constructor(name: string) {
    super(`stopped while waiting for ${name}`);
    this.name = 'StartAbortedError';
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const waitUntilReady = async (
  name: string,
  probe: Probe,
  timeoutMs: number,
  signal: AbortSignal,
): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (signal.aborted) throw new StartAbortedError(name);
    if (await probe()) return;
    await sleep(POLL_INTERVAL_MS);
  }
  throw new NotReadyError(name, timeoutMs);
};

export const httpOk =
  (url: string): Probe =>
  async () => {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(HTTP_PROBE_TIMEOUT_MS) });
      await response.arrayBuffer();
      return response.ok;
    } catch {
      return false;
    }
  };

export const commandSucceeds =
  (command: string, args: string[]): Probe =>
  () =>
    new Promise((resolve) => {
      const child = spawn(command, args, {
        env: { PATH: process.env.PATH ?? '' },
        stdio: 'ignore',
      });
      child.once('error', () => resolve(false));
      child.once('exit', (code) => resolve(code === 0));
    });
