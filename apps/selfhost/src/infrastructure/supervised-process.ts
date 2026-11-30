import { type ChildProcess } from 'node:child_process';

import { nextFailureCount, restartDelayMs } from '../domain/restart-policy';

import { type ProcessSpec, spawnProcess } from './command';
import { type Logger } from './json-logger';

const STOP_TIMEOUT_MS = 25_000;
const FAILURES_WORTH_AN_ERROR = 5;

const hasExited = (child: ChildProcess): boolean =>
  child.exitCode !== null || child.signalCode !== null;

export class SupervisedProcess {
  private child: ChildProcess | null = null;
  private stopping = false;
  private failures = 0;
  private restartTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly spec: ProcessSpec,
    private readonly logger: Logger,
  ) {}

  get name(): string {
    return this.spec.name;
  }

  start(): void {
    this.stopping = false;
    this.launch();
  }

  async stop(): Promise<void> {
    this.stopping = true;
    if (this.restartTimer) clearTimeout(this.restartTimer);
    const child = this.child;
    if (!child || hasExited(child)) return;
    await new Promise<void>((resolve) => {
      const forceKill = setTimeout(() => child.kill('SIGKILL'), STOP_TIMEOUT_MS);
      child.once('exit', () => {
        clearTimeout(forceKill);
        resolve();
      });
      child.kill(this.spec.stopSignal ?? 'SIGTERM');
    });
  }

  private launch(): void {
    const startedAt = Date.now();
    let child: ChildProcess;
    try {
      child = spawnProcess(this.spec);
    } catch (error) {
      this.child = null;
      this.handleEnd(0, null, null, error instanceof Error ? error : new Error(String(error)));
      return;
    }
    this.child = child;
    let handled = false;
    const onEnd = (exitCode: number | null, signal: NodeJS.Signals | null, error?: Error) => {
      if (handled) return;
      handled = true;
      this.handleEnd(Date.now() - startedAt, exitCode, signal, error);
    };
    child.once('spawn', () =>
      this.logger.info('process.started', { process: this.spec.name, pid: child.pid }),
    );
    child.once('error', (error) => onEnd(null, null, error));
    child.once('exit', (code, signal) => onEnd(code, signal));
  }

  private handleEnd(
    ranForMs: number,
    exitCode: number | null,
    signal: NodeJS.Signals | null,
    error?: Error,
  ): void {
    if (this.stopping) {
      this.logger.info('process.stopped', { process: this.spec.name, exit_code: exitCode, signal });
      return;
    }
    this.failures = nextFailureCount(this.failures, ranForMs);
    const delayMs = restartDelayMs(this.failures);
    const fields = {
      process: this.spec.name,
      exit_code: exitCode,
      signal,
      restart_in_ms: delayMs,
      failures: this.failures,
    };
    if (this.failures >= FAILURES_WORTH_AN_ERROR) {
      this.logger.error(
        'process.crash_looping',
        error ?? new Error(`${this.spec.name} exited with ${signal ?? exitCode}`),
        fields,
      );
    } else {
      this.logger.warn(
        'process.exited',
        error ? { ...fields, error_message: error.message } : fields,
      );
    }
    this.restartTimer = setTimeout(() => this.launch(), delayMs);
  }
}
