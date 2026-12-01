import { type TakenBackup } from '../application/take-backup';

import { type Logger } from './json-logger';

const MS_PER_HOUR = 60 * 60 * 1_000;

export const logTakenBackup = (
  logger: Logger,
  { backup, removed, rotationFailure }: TakenBackup,
): void => {
  logger.info('backup.taken', {
    backup: backup.name,
    reason: backup.reason,
    bytes: backup.bytes,
    removed: removed.length,
  });
  if (rotationFailure !== undefined) {
    logger.warn('backup.rotation_failed', {
      reason: rotationFailure instanceof Error ? rotationFailure.message : String(rotationFailure),
      hint: 'The new backup is saved. Older ones were not removed this time',
    });
  }
};

export class BackupSchedule {
  private timer: NodeJS.Timeout | null = null;
  private checking = false;
  private stopped = false;
  private failuresInARow = 0;

  constructor(
    private readonly takeIfDue: () => Promise<TakenBackup | null>,
    private readonly logger: Logger,
    private readonly checkIntervalMs = MS_PER_HOUR,
  ) {}

  start(): void {
    if (this.timer) return;
    this.stopped = false;
    this.timer = setInterval(() => void this.check(), this.checkIntervalMs);
    this.timer.unref();
    void this.check();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async check(): Promise<void> {
    if (this.checking || this.stopped) return;
    this.checking = true;
    try {
      const taken = await this.takeIfDue();
      this.failuresInARow = 0;
      if (taken) logTakenBackup(this.logger, taken);
    } catch (error) {
      if (!this.stopped) this.reportFailure(error);
    } finally {
      this.checking = false;
    }
  }

  private reportFailure(error: unknown): void {
    this.failuresInARow += 1;
    if (this.failuresInARow === 1) {
      this.logger.error('backup.failed', error);
      return;
    }
    this.logger.warn('backup.still_failing', {
      failures_in_a_row: this.failuresInARow,
      reason: error instanceof Error ? error.message : String(error),
    });
  }
}
