import { type ChildProcess, spawn } from 'node:child_process';

import { type ProcessEnvironment } from './service-environment';

export interface ProcessSpec {
  name: string;
  command: string;
  args: string[];
  cwd?: string;
  env?: ProcessEnvironment;
  uid?: number;
  gid?: number;
  stopSignal?: NodeJS.Signals;
}

const CHILD_HOME = '/tmp';
const MAX_CAPTURED_STDERR = 2_000;

export const spawnProcess = (
  spec: ProcessSpec,
  stdio: 'inherit' | 'pipe' = 'inherit',
): ChildProcess =>
  spawn(spec.command, spec.args, {
    cwd: spec.cwd,
    env: { PATH: process.env.PATH ?? '', HOME: CHILD_HOME, ...spec.env },
    uid: spec.uid,
    gid: spec.gid,
    stdio: ['ignore', stdio, stdio],
  });

export class CommandFailedError extends Error {
  constructor(
    readonly command: string,
    readonly exitCode: number | null,
    readonly signal: NodeJS.Signals | null,
    readonly stderr = '',
  ) {
    super(`${command} exited with ${signal ?? exitCode}${stderr ? `: ${stderr}` : ''}`);
    this.name = 'CommandFailedError';
  }
}

export const runToCompletion = (
  spec: ProcessSpec,
  onSpawn: (child: ChildProcess) => void = () => undefined,
): Promise<void> =>
  new Promise((resolve, reject) => {
    const child = spawnProcess(spec);
    onSpawn(child);
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new CommandFailedError(spec.name, code, signal));
    });
  });

export const captureOutput = (spec: ProcessSpec): Promise<string> =>
  new Promise((resolve, reject) => {
    const child = spawnProcess(spec, 'pipe');
    let stdout = '';
    let stderr = '';
    child.stdout?.on('data', (chunk: Buffer) => (stdout += chunk.toString('utf8')));
    child.stderr?.on('data', (chunk: Buffer) => (stderr += chunk.toString('utf8')));
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      if (code === 0) resolve(stdout.trim());
      else
        reject(
          new CommandFailedError(
            spec.name,
            code,
            signal,
            stderr.trim().slice(0, MAX_CAPTURED_STDERR),
          ),
        );
    });
  });
