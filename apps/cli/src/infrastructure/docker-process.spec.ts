import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Interrupted, RuntimeFailure } from '../application/ports';

import { dockerProcess, failureOf, mustSucceed } from './docker-process';
import { type AbortSource } from './interrupt-handling';

const STAND_IN = `#!/bin/sh
case "$1" in
  say) echo "args: $*"; echo "setting: $EXTRA_SETTING" ;;
  pull) echo "a12bd3844df3: Pulling fs layer"; echo "a12bd3844df3: Pull complete" ;;
  fail) echo "no space left on device" >&2; exit 3 ;;
  wait) sleep 30 ;;
esac
`;

class TestInterruption implements AbortSource {
  interrupted = false;
  private readonly watchers = new Set<() => void>();

  whenInterrupted(react: () => void): () => void {
    this.watchers.add(react);
    return () => void this.watchers.delete(react);
  }

  interrupt(): void {
    this.interrupted = true;
    for (const react of [...this.watchers]) react();
  }

  get watching(): number {
    return this.watchers.size;
  }
}

describe('dockerProcess', () => {
  let folder: string;
  let interruption: TestInterruption;

  const docker = (path = folder) =>
    dockerProcess({
      environment: { PATH: `${path}:/usr/bin:/bin` },
      platform: process.platform,
      interruption,
    });

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'ratingo-docker-'));
    writeFileSync(join(folder, 'docker'), STAND_IN);
    chmodSync(join(folder, 'docker'), 0o755);
    interruption = new TestInterruption();
  });

  afterEach(() => rmSync(folder, { recursive: true, force: true }));

  it('runs docker with the arguments and passes extra settings through the environment', async () => {
    const finished = await docker()(['say', 'hello'], {
      extraEnvironment: { EXTRA_SETTING: 'key' },
    });

    expect(finished).toEqual({
      found: true,
      exitCode: 0,
      stdout: 'args: say hello\nsetting: key\n',
      stderr: '',
    });
  });

  it('hands over the output while the command is still running', async () => {
    const seen: string[] = [];

    const finished = await docker()(['pull'], { onOutput: (text) => void seen.push(text) });

    expect(seen.join('')).toBe(finished.stdout);
    expect(finished.stdout).toContain('a12bd3844df3: Pull complete');
  });

  it('reports the exit code and what was written to stderr', async () => {
    expect(await docker()(['fail'])).toMatchObject({
      found: true,
      exitCode: 3,
      stderr: 'no space left on device\n',
    });
  });

  it('says docker is not there instead of throwing', async () => {
    const emptyFolder = mkdtempSync(join(tmpdir(), 'ratingo-empty-'));
    try {
      const finished = await dockerProcess({
        environment: { PATH: emptyFolder },
        platform: process.platform,
        interruption,
      })(['say']);

      expect(finished).toMatchObject({ found: false, exitCode: 1 });
    } finally {
      rmSync(emptyFolder, { recursive: true, force: true });
    }
  });

  it('cuts short a step that may be cut short', async () => {
    const waiting = docker()(['wait'], { abortable: true });
    setTimeout(() => interruption.interrupt(), 100);

    await expect(waiting).rejects.toThrow(Interrupted);
    expect(interruption.watching).toBe(0);
  });

  it('does not even begin such a step once interrupted', async () => {
    interruption.interrupted = true;

    await expect(docker()(['say'], { abortable: true })).rejects.toThrow(Interrupted);
  });

  it('lets a step that changes things finish, interrupted or not', async () => {
    interruption.interrupted = true;

    expect(await docker()(['say', 'stop'])).toMatchObject({ exitCode: 0 });
  });

  it('turns a failed command into a failure that carries its reason', async () => {
    const run = docker();

    await expect(mustSucceed(run, ['fail'])).rejects.toMatchObject({ reason: 'disk-full' });
    expect(await mustSucceed(run, ['say'])).toContain('args: say');
    expect(failureOf({ found: true, exitCode: 1, stdout: 'only here\n', stderr: ' \n' })).toEqual(
      new RuntimeFailure('other', 'only here'),
    );
  });
});
