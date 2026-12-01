import { type ChildProcess, spawn } from 'node:child_process';

import { Interrupted, RuntimeFailure } from '../application/ports';
import { type Environment } from '../domain/config';
import { type Settings } from '../domain/container-plan';

import { failureReasonIn, tellingLineOf } from './docker-output';
import { type AbortSource } from './interrupt-handling';

const DOCKER = 'docker';
const NOT_FOUND = 'ENOENT';
const ALREADY_GONE = 'ESRCH';
const FAILED = 1;
const WINDOWS = 'win32';
const ENCODING = 'utf8';

export interface Finished {
  found: boolean;
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface DockerCallOptions {
  extraEnvironment?: Settings;
  abortable?: boolean;
  onOutput?: (text: string) => void;
}

export type RunDocker = (args: readonly string[], options?: DockerCallOptions) => Promise<Finished>;

export interface DockerHost {
  environment: Environment;
  platform: string;
  interruption: AbortSource;
}

const collect = (stream: NodeJS.ReadableStream, keep: (text: string) => void): void => {
  stream.setEncoding(ENCODING);
  stream.on('data', keep);
};

const cutShort = (child: ChildProcess, ownGroup: boolean): void => {
  if (!ownGroup || child.pid === undefined) {
    child.kill();
    return;
  }
  try {
    process.kill(-child.pid);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== ALREADY_GONE) throw error;
  }
};

export const dockerProcess =
  ({ environment, platform, interruption }: DockerHost): RunDocker =>
  (args, { extraEnvironment, abortable = false, onOutput } = {}) =>
    new Promise((resolve, reject) => {
      if (abortable && interruption.interrupted) {
        reject(new Interrupted());
        return;
      }
      const ownGroup = platform !== WINDOWS;
      const child = spawn(DOCKER, [...args], {
        env: { ...environment, ...extraEnvironment },
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: ownGroup,
        windowsHide: true,
      });
      let stdout = '';
      let stderr = '';
      collect(child.stdout, (text) => {
        stdout += text;
        onOutput?.(text);
      });
      collect(child.stderr, (text) => {
        stderr += text;
      });
      const stopWatching = abortable
        ? interruption.whenInterrupted(() => cutShort(child, ownGroup))
        : () => undefined;
      child.once('error', (error: NodeJS.ErrnoException) => {
        stopWatching();
        resolve({
          found: error.code !== NOT_FOUND,
          exitCode: FAILED,
          stdout,
          stderr: error.message,
        });
      });
      child.once('close', (code) => {
        stopWatching();
        if (abortable && interruption.interrupted) reject(new Interrupted());
        else resolve({ found: true, exitCode: code ?? FAILED, stdout, stderr });
      });
    });

export const failureOf = ({ stderr, stdout }: Finished): RuntimeFailure => {
  const output = stderr.trim() === '' ? stdout : stderr;
  return new RuntimeFailure(failureReasonIn(output), tellingLineOf(output));
};

export const mustSucceed = async (
  run: RunDocker,
  args: readonly string[],
  options?: DockerCallOptions,
): Promise<string> => {
  const finished = await run(args, options);
  if (finished.exitCode !== 0) throw failureOf(finished);
  return finished.stdout;
};
